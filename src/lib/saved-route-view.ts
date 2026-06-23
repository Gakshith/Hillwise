// Pure view helpers for a persisted saved_routes row.

import type { Database } from '@/lib/database.types';
import type { EffortBucket } from '@/lib/types';
import { formatStat } from '@/lib/units';

export type SavedRoute = Database['public']['Tables']['saved_routes']['Row'];

export function savedRouteSummary(row: SavedRoute): {
  title: string;
  stat: string;
  bucket: EffortBucket;
  score: number;
} {
  return {
    title: `${row.origin_label} → ${row.dest_label}`,
    stat: formatStat(row.distance_m, row.ascent_m),
    bucket: row.effort_bucket as EffortBucket,
    score: row.effort_score,
  };
}
