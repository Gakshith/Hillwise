// Pure progress-along-route math for follow-mode navigation.

import type { ElevationSample, LngLat, Vehicle } from '@/lib/types';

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

/** Snap a position to the nearest route vertex and sum the distance left to the end. */
export function progressAlongRoute(
  coords: LngLat[],
  position: LngLat,
): { index: number; remainingM: number } {
  if (coords.length === 0) return { index: 0, remainingM: 0 };
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversine(coords[i], position);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  let remaining = 0;
  for (let i = best; i < coords.length - 1; i++) {
    remaining += haversine(coords[i], coords[i + 1]);
  }
  return { index: best, remainingM: remaining };
}

/**
 * A short "leader" segment from the live position to the nearest route vertex,
 * so the location dot visually connects to the line (like Google/Apple Maps)
 * instead of floating with a gap. Null when there's no route/position.
 */
export function connectorLine(
  coords: LngLat[],
  position: LngLat | null,
): [LngLat, LngLat] | null {
  if (!position || coords.length === 0) return null;
  const { index } = progressAlongRoute(coords, position);
  return [position, coords[index]];
}

// Rough average riding speeds (m/s) per vehicle.
const SPEEDS: Record<Vehicle, number> = {
  bike: 4.5,
  ebike: 6.0,
  scooter: 5.0,
  walk: 1.4,
};

export function etaSeconds(remainingM: number, vehicle: Vehicle): number {
  return Math.round(remainingM / SPEEDS[vehicle]);
}

/** Total remaining climb (m) for the portion of the profile past `coveredDistanceM`. */
export function remainingAscentM(
  profile: ElevationSample[],
  coveredDistanceM: number,
): number {
  let ascent = 0;
  for (let i = 1; i < profile.length; i++) {
    if (profile[i].distanceM > coveredDistanceM) {
      const delta = profile[i].elevationM - profile[i - 1].elevationM;
      if (delta > 0) ascent += delta;
    }
  }
  return ascent;
}
