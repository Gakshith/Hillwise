import type { ElevationSample, RouteStats } from '@/lib/types';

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
