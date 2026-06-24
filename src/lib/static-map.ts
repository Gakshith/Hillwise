// Mapbox Static Images API helper — renders a route as a single map image that
// works identically on web, iOS, and Android (no native map SDK / dev build needed).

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
};

/** Build a Static Images API URL that overlays the route as a GeoJSON line. */
export function staticMapUrl(coords: LngLat[], opts: StaticMapOptions): string {
  if (coords.length === 0) return '';
  const width = opts.width ?? 640;
  const height = opts.height ?? 360;
  const style = opts.style ?? 'mapbox/outdoors-v12';
  const stroke = opts.stroke ?? 'EA580C';

  const geojson = {
    type: 'Feature',
    properties: { stroke: `#${stroke}`, 'stroke-width': 4 },
    geometry: {
      type: 'LineString',
      coordinates: capCoordinates(coords, 100).map((c) => [c.lng, c.lat]),
    },
  };

  const overlay = `geojson(${encodeURIComponent(JSON.stringify(geojson))})`;
  return (
    `https://api.mapbox.com/styles/v1/${style}/static/${overlay}` +
    `/auto/${width}x${height}@2x?padding=40&access_token=${opts.token}`
  );
}
