import type {
  EffortBucket,
  EffortResult,
  ElevationSample,
  RouteStats,
  Vehicle,
} from '@/lib/types';

export function computeRouteStats(samples: ElevationSample[]): RouteStats {
  let ascentM = 0;
  let descentM = 0;
  let maxGrade = 0;
  let uphillGradeSum = 0;
  let uphillCount = 0;

  for (let i = 1; i < samples.length; i++) {
    const run = samples[i].distanceM - samples[i - 1].distanceM;
    const rise = samples[i].elevationM - samples[i - 1].elevationM;
    if (run <= 0) continue;
    const grade = rise / run;
    if (rise > 0) {
      ascentM += rise;
      uphillGradeSum += grade;
      uphillCount += 1;
      if (grade > maxGrade) maxGrade = grade;
    } else {
      descentM += -rise;
    }
  }

  const distanceM = samples.length ? samples[samples.length - 1].distanceM : 0;
  const avgGrade = uphillCount ? uphillGradeSum / uphillCount : 0;
  return { distanceM, ascentM, descentM, maxGrade, avgGrade };
}

type VehicleProfile = { uphillK: number; downhillRelief: number };

// Higher uphillK = steeper climbs hurt more. e-bike lowest (motor assist).
export const VEHICLE_PROFILES: Record<Vehicle, VehicleProfile> = {
  bike: { uphillK: 6.0, downhillRelief: 1.5 },
  ebike: { uphillK: 1.5, downhillRelief: 0.5 },
  scooter: { uphillK: 3.0, downhillRelief: 1.0 },
  walk: { uphillK: 4.0, downhillRelief: 0.8 },
};

function bucketFor(score: number): EffortBucket {
  if (score < 25) return 'Easy';
  if (score < 60) return 'Moderate';
  return 'Hard';
}

/** Grade-adjusted "effort cost" of a route, normalized to a 0–100 score. */
export function scoreEffort(samples: ElevationSample[], vehicle: Vehicle): EffortResult {
  const profile = VEHICLE_PROFILES[vehicle];
  const stats = computeRouteStats(samples);

  let cost = 0;
  for (let i = 1; i < samples.length; i++) {
    const run = samples[i].distanceM - samples[i - 1].distanceM;
    const rise = samples[i].elevationM - samples[i - 1].elevationM;
    if (run <= 0) continue;
    const grade = rise / run;
    const k = grade >= 0 ? profile.uphillK : profile.downhillRelief;
    const factor = Math.max(0.3, 1 + k * grade);
    cost += run * factor;
  }

  const ratio = stats.distanceM > 0 ? cost / stats.distanceM : 1;
  const score = Math.min(100, Math.max(0, Math.round((ratio - 1) * 100)));
  return { score, bucket: bucketFor(score), stats };
}

export type RankedRoute<T> = { item: T; effort: EffortResult };

/** Rank arbitrary items easiest-first, given a way to read their samples. */
export function rankRoutes<T>(
  items: T[],
  vehicle: Vehicle,
  getSamples: (item: T) => ElevationSample[],
): RankedRoute<T>[] {
  return items
    .map((item) => ({ item, effort: scoreEffort(getSamples(item), vehicle) }))
    .sort((a, b) => a.effort.score - b.effort.score);
}
