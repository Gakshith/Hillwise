import type { LngLat } from '@/lib/types';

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
