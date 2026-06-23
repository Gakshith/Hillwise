import { formatStat } from '@/lib/units';
import type { EffortBucket, PlannedRoute } from '@/lib/types';

const BUCKET_COLORS: Record<EffortBucket, string> = {
  Easy: '#34C759',
  Moderate: '#FF9F0A',
  Hard: '#FF3B30',
};

/** Reduce a planned route to the fields a route card needs to render. */
export function routeCardSummary(route: PlannedRoute): {
  stat: string;
  bucket: EffortBucket;
  score: number;
} {
  const { stats, bucket, score } = route.effort;
  return {
    stat: formatStat(stats.distanceM, stats.ascentM),
    bucket,
    score,
  };
}

/** Color associated with an effort bucket for badges/pills. */
export function bucketColor(bucket: EffortBucket): string {
  return BUCKET_COLORS[bucket];
}
