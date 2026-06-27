// Follow graph data access.
import { supabase } from '@/lib/supabase';

export type FollowStats = { followers: number; following: number; isFollowing: boolean };

export async function followUser(myId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .insert({ follower_id: myId, following_id: targetId });
  if (error) throw error;
}

export async function unfollowUser(myId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', myId)
    .eq('following_id', targetId);
  if (error) throw error;
}

/** Follower/following counts for a user + whether the signed-in caller follows them. */
export async function getFollowStats(targetId: string): Promise<FollowStats> {
  const { data, error } = await supabase.rpc('follow_stats', { p_user: targetId });
  if (error) throw error;
  const row = (data as { followers: number; following: number; is_following: boolean }[])[0];
  return {
    followers: row?.followers ?? 0,
    following: row?.following ?? 0,
    isFollowing: row?.is_following ?? false,
  };
}
