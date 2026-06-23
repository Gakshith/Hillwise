import UPNG from 'upng-js';

import type { ElevationSample, LngLat } from '@/lib/types';

/** Mapbox Terrain-RGB elevation decode (meters). */
export function decodeTerrainRgb(r: number, g: number, b: number): number {
  return -10000 + (r * 65536 + g * 256 + b) * 0.1;
}

const EARTH_R = 6371000; // m

function haversine(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

function lerp(a: LngLat, b: LngLat, t: number): LngLat {
  return { lng: a.lng + (b.lng - a.lng) * t, lat: a.lat + (b.lat - a.lat) * t };
}

/** Resample a polyline to ~`spacingM` spacing, always keeping the endpoints. */
export function sampleCoordinates(coords: LngLat[], spacingM: number): LngLat[] {
  if (coords.length < 2) return [...coords];
  const out: LngLat[] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const segLen = haversine(coords[i - 1], coords[i]);
    const steps = Math.max(1, Math.floor(segLen / spacingM));
    for (let s = 1; s <= steps; s++) {
      out.push(lerp(coords[i - 1], coords[i], s / steps));
    }
  }
  return out;
}

const TILE_SIZE = 256;
const ZOOM = 14; // ~good resolution for city routing

type ReadElevations = (points: LngLat[]) => Promise<number[]>;

export type ElevationOptions = {
  spacingM?: number;
  /** Upper bound on sampled points, so long routes don't trigger hundreds of tile fetches. */
  maxPoints?: number;
  readElevations?: ReadElevations;
};

/** Downsample a point list to at most `max`, always keeping the last point. */
function capPoints(points: LngLat[], max: number): LngLat[] {
  if (points.length <= max) return points;
  const step = Math.ceil(points.length / max);
  const out = points.filter((_, i) => i % step === 0);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

function cumulativeDistances(points: LngLat[]): number[] {
  const dists = [0];
  for (let i = 1; i < points.length; i++) {
    dists.push(dists[i - 1] + haversine(points[i - 1], points[i]));
  }
  return dists;
}

/** Build an elevation profile for a route polyline. */
export async function getElevationProfile(
  coords: LngLat[],
  opts: ElevationOptions = {},
): Promise<ElevationSample[]> {
  const spacingM = opts.spacingM ?? 100;
  const maxPoints = opts.maxPoints ?? 120;
  const readElevations = opts.readElevations ?? readElevationsFromMapbox;
  const points = capPoints(sampleCoordinates(coords, spacingM), maxPoints);
  const elevations = await readElevations(points);
  const dists = cumulativeDistances(points);
  return points.map((_, i) => ({
    distanceM: dists[i],
    elevationM: elevations[i] ?? elevations[i - 1] ?? 0,
  }));
}

function lngLatToTilePixel(p: LngLat, zoom: number) {
  const n = 2 ** zoom;
  const x = ((p.lng + 180) / 360) * n;
  const latRad = (p.lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    tx: Math.floor(x),
    ty: Math.floor(y),
    px: Math.floor((x - Math.floor(x)) * TILE_SIZE),
    py: Math.floor((y - Math.floor(y)) * TILE_SIZE),
  };
}

// Real reader: fetch Terrain-RGB tiles and decode the pixel under each point.
// Tiles are cached per (tx,ty) so a route reuses them. Token comes from mapbox.ts.
async function readElevationsFromMapbox(points: LngLat[]): Promise<number[]> {
  const { MAPBOX_TOKEN } = await import('@/lib/mapbox');
  const cache = new Map<string, Uint8Array>();

  async function tileRgba(tx: number, ty: number): Promise<Uint8Array> {
    const key = `${tx}/${ty}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const url =
      `https://api.mapbox.com/v4/mapbox.terrain-rgb/${ZOOM}/${tx}/${ty}@2x.pngraw` +
      `?access_token=${MAPBOX_TOKEN}`;
    const res = await fetch(url);
    const img = UPNG.decode(await res.arrayBuffer());
    const rgba = new Uint8Array(UPNG.toRGBA8(img)[0]);
    cache.set(key, rgba);
    return rgba;
  }

  const out: number[] = [];
  for (const p of points) {
    const { tx, ty, px, py } = lngLatToTilePixel(p, ZOOM);
    const rgba = await tileRgba(tx, ty);
    // @2x tiles are 512px wide; scale pixel coords accordingly.
    const size = Math.sqrt(rgba.length / 4);
    const idx =
      (Math.floor(py * (size / TILE_SIZE)) * size +
        Math.floor(px * (size / TILE_SIZE))) *
      4;
    out.push(decodeTerrainRgb(rgba[idx], rgba[idx + 1], rgba[idx + 2]));
  }
  return out;
}
