// Rider stats data access: period aggregates + PRs from the get_rider_stats RPC,
// plus ride dates for the (pure) streak calc in stats-core.
import { supabase } from '@/lib/supabase';

export { formatDuration, weekStreak } from '@/lib/stats-core';

export type StatsPeriod = 'week' | 'month' | 'all';

export type RiderStats = {
  distanceM: number;
  ascentM: number;
  durationS: number;
  rideCount: number;
  prDistanceM: number;
  prAscentM: number;
};

export async function getRiderStats(userId: string, period: StatsPeriod): Promise<RiderStats> {
  const { data, error } = await supabase
    .rpc('get_rider_stats', { p_user: userId, p_period: period })
    .single();
  if (error) throw error;
  const r = (data ?? {}) as Record<string, number>;
  return {
    distanceM: r.distance_m ?? 0,
    ascentM: r.ascent_m ?? 0,
    durationS: r.duration_s ?? 0,
    rideCount: r.ride_count ?? 0,
    prDistanceM: r.pr_distance_m ?? 0,
    prAscentM: r.pr_ascent_m ?? 0,
  };
}

/** Recent ride start dates (newest first) for the streak calc. */
export async function getRideDates(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('started_at')
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((row: { started_at: string }) => row.started_at);
}
