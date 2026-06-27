// Mapbox Static Images API helper — renders a route as a single map image that
// works identically on web, iOS, and Android (no native map SDK / dev build needed).

import { capSegments, type ColorSegment } from '@/lib/route-gradient';
import type { LngLat } from '@/lib/types';

/** Downsample a polyline to at most `max` points, always keeping the endpoints. */
export function capCoordinates(coords: LngLat[], max: number): LngLat[] {
  if (coords.length <= max) return coords;
  const step = Math.ceil(coords.length / max);
  const out: LngLat[] = [];
  for (let i = 0; i < coords.length; i += step) out.push(coords[i]);
  const last = coords[coords.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

type StaticMapOptions = {
  token: string;
  width?: number;
  height?: number;
  style?: string;
  stroke?: string; // hex without '#'
  segments?: ColorSegment[]; // when present, draw multi-color FeatureCollection
  markers?: { lngLat: LngLat; color: string }[]; // color = hex without '#'
};

/** Build a Static Images API URL that overlays the route as a GeoJSON line. */
export function staticMapUrl(coords: LngLat[], opts: StaticMapOptions): string {
  if (coords.length === 0) return '';
  const width = opts.width ?? 640;
  const height = opts.height ?? 360;
  const style = opts.style ?? 'mapbox/outdoors-v12';

  // ~5 decimals ≈ 1m precision; full floats roughly double the (encoded) URL length.
  const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

  let overlayJson: object;
  if (opts.segments && opts.segments.length > 0) {
    // A noisy elevation profile yields many tiny color runs; per-feature JSON is
    // what blows up the URL, so cap the run count first, then the point budget.
    const segs = capSegments(opts.segments, 8);
    const totalPts = segs.reduce((n, s) => n + s.coords.length, 0) || 1;
    // Cap TOTAL points across every segment so the encoded GeoJSON stays under
    // Mapbox's ~8KB URL limit; distribute the budget by each segment's length.
    const TOTAL_BUDGET = 48;
    overlayJson = {
      type: 'FeatureCollection',
      features: segs.map((s) => {
        const budget = Math.max(2, Math.round((TOTAL_BUDGET * s.coords.length) / totalPts));
        return {
          type: 'Feature',
          properties: { stroke: s.color, 'stroke-width': 4 },
          geometry: {
            type: 'LineString',
            coordinates: capCoordinates(s.coords, budget).map((c) => [round5(c.lng), round5(c.lat)]),
          },
        };
      }),
    };
  } else {
    overlayJson = {
      type: 'Feature',
      properties: { stroke: `#${opts.stroke ?? 'EA580C'}`, 'stroke-width': 4 },
      geometry: {
        type: 'LineString',
        coordinates: capCoordinates(coords, 100).map((c) => [round5(c.lng), round5(c.lat)]),
      },
    };
  }

  const overlay = `geojson(${encodeURIComponent(JSON.stringify(overlayJson))})`;
  const pins = (opts.markers ?? [])
    .map((m) => `pin-s+${m.color}(${round5(m.lngLat.lng)},${round5(m.lngLat.lat)})`)
    .join(',');
  const overlays = pins ? `${pins},${overlay}` : overlay;
  return (
    `https://api.mapbox.com/styles/v1/${style}/static/${overlays}` +
    `/auto/${width}x${height}@2x?padding=40&access_token=${opts.token}`
  );
}
