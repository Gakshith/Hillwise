// Weekly friends leaderboard data access — wraps the friends_leaderboard RPC.
import { supabase } from '@/lib/supabase';
import { addWeeks, type LeaderRow } from '@/lib/leaderboard-core';

type Row = {
  user_id: string; name: string; avatar_url: string | null;
  distance_m: number; ascent_m: number; rides: number;
};

export async function getFriendsLeaderboard(weekStart: Date): Promise<LeaderRow[]> {
  const p_start = weekStart.toISOString();
  const p_end = addWeeks(weekStart, 1).toISOString();
  const { data, error } = await supabase.rpc('friends_leaderboard', { p_start, p_end });
  if (error) throw error;
  return (data as Row[]).map((r) => ({
    userId: r.user_id, name: r.name, avatarUrl: r.avatar_url,
    distanceM: r.distance_m, ascentM: r.ascent_m, rides: r.rides,
  }));
}
