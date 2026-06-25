// Synthetic position that moves along a route polyline — lets follow mode be
// verified on desktop where real GPS never moves.
import type { LngLat } from '@/lib/types';

const EARTH_R = 6371000;
function haversine(a: LngLat, b: LngLat): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

/** Point at cumulative distance `distanceM` along the polyline (clamped to the ends). */
export function advanceAlong(coords: LngLat[], distanceM: number): LngLat {
  if (coords.length === 0) return { lng: 0, lat: 0 };
  if (coords.length === 1 || distanceM <= 0) return coords[0];
  let remaining = distanceM;
  for (let i = 1; i < coords.length; i++) {
    const legLen = haversine(coords[i - 1], coords[i]);
    if (remaining <= legLen) {
      const t = legLen > 0 ? remaining / legLen : 0;
      return {
        lng: coords[i - 1].lng + (coords[i].lng - coords[i - 1].lng) * t,
        lat: coords[i - 1].lat + (coords[i].lat - coords[i - 1].lat) * t,
      };
    }
    remaining -= legLen;
  }
  return coords[coords.length - 1];
}
