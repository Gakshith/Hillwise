// Trail difficulty derived from length + climb (distinct from effort_bucket, which
// is hilliness only). Thresholds are tunable; see spec 2026-06-28.
export type Difficulty = 'Easy' | 'Moderate' | 'Hard';

const MI = 1609.34;
const FT = 0.3048;

export function difficultyFromMetrics(distanceM: number, ascentM: number): Difficulty {
  const mi = distanceM / MI;
  const ft = ascentM / FT;
  if (mi > 12 || ft > 1500) return 'Hard';
  if (mi < 5 && ft < 250) return 'Easy';
  return 'Moderate';
}
