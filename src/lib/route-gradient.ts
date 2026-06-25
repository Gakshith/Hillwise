// Pure helpers that turn a route's elevation profile into map colors.
import type { ElevationSample, LngLat } from '@/lib/types';

export const GREEN = '#16A34A';
export const YELLOW = '#EAB308';
export const ORANGE = '#F97316';
export const RED = '#DC2626';

/** Color for a signed grade (uphill positive). Flat and all downhill = green. */
export function gradeColor(grade: number): string {
  if (grade <= 0.03) return GREEN;
  if (grade <= 0.06) return YELLOW;
  if (grade <= 0.1) return ORANGE;
  return RED;
}

/** Grade of the profile segment covering cumulative distance `distanceM` (clamped). */
export function gradeAt(profile: ElevationSample[], distanceM: number): number {
  if (profile.length < 2) return 0;
  const last = profile[profile.length - 1].distanceM;
  const d = Math.max(profile[0].distanceM, Math.min(distanceM, last));
  for (let i = 1; i < profile.length; i++) {
    if (d <= profile[i].distanceM) {
      const run = profile[i].distanceM - profile[i - 1].distanceM;
      if (run <= 0) return 0;
      return (profile[i].elevationM - profile[i - 1].elevationM) / run;
    }
  }
  return 0;
}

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

export type ColorSegment = { coords: LngLat[]; color: string };

/** Split a polyline into runs of one color each, by per-leg grade from the profile. */
export function colorSegments(coords: LngLat[], profile: ElevationSample[]): ColorSegment[] {
  if (coords.length < 2) return [];
  const runs: ColorSegment[] = [];
  let cum = 0;
  let current: ColorSegment | null = null;
  for (let i = 1; i < coords.length; i++) {
    const legLen = haversine(coords[i - 1], coords[i]);
    const color = gradeColor(gradeAt(profile, cum + legLen / 2));
    cum += legLen;
    if (!current || current.color !== color) {
      current = { coords: [coords[i - 1], coords[i]], color };
      runs.push(current);
    } else {
      current.coords.push(coords[i]);
    }
  }
  return runs;
}

/** Reduce a colored polyline to at most `maxRuns` runs by repeatedly merging the
 *  shortest run into its longer neighbor. Keeps the static-map overlay URL small
 *  (per-feature JSON dominates its length) while preserving the prominent bands. */
export function capSegments(segments: ColorSegment[], maxRuns: number): ColorSegment[] {
  if (segments.length <= maxRuns) return segments;
  const runs = segments.map((s) => ({ coords: [...s.coords], color: s.color }));
  while (runs.length > maxRuns) {
    let idx = 0;
    for (let i = 1; i < runs.length; i++) {
      if (runs[i].coords.length < runs[idx].coords.length) idx = i;
    }
    const left = idx > 0 ? runs[idx - 1] : null;
    const right = idx < runs.length - 1 ? runs[idx + 1] : null;
    if (left && (!right || left.coords.length >= right.coords.length)) {
      // append, dropping the shared boundary vertex
      left.coords.push(...runs[idx].coords.slice(1));
    } else if (right) {
      right.coords = [...runs[idx].coords.slice(0, -1), ...right.coords];
    }
    runs.splice(idx, 1);
  }
  return runs;
}

export type GradientStop = { t: number; color: string };

/** Normalized [0,1] color stops for Mapbox GL `line-gradient` (step style). */
export function gradientStops(profile: ElevationSample[], totalDistanceM: number): GradientStop[] {
  if (profile.length < 2 || totalDistanceM <= 0) return [{ t: 0, color: gradeColor(0) }];
  const stops: GradientStop[] = [];
  for (let i = 1; i < profile.length; i++) {
    const run = profile[i].distanceM - profile[i - 1].distanceM;
    if (run <= 0) continue;
    const color = gradeColor((profile[i].elevationM - profile[i - 1].elevationM) / run);
    const t = Math.min(1, Math.max(0, profile[i - 1].distanceM / totalDistanceM));
    if (stops.length === 0) stops.push({ t: 0, color });
    else if (stops[stops.length - 1].color !== color) {
      stops.push({ t: Math.max(t, stops[stops.length - 1].t + 1e-4), color });
    }
  }
  if (stops.length === 0) return [{ t: 0, color: gradeColor(0) }];
  if (stops[0].t !== 0) stops[0] = { t: 0, color: stops[0].color };
  return stops;
}
