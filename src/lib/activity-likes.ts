// Activity likes data access. Mirror of saved-route-bookmarks.ts.
import { supabase } from '@/lib/supabase';

export async function likeActivity(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase.from('activity_likes').insert({ user_id: userId, ride_id: rideId });
  if (error) throw error;
}

export async function unlikeActivity(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase
    .from('activity_likes')
    .delete()
    .eq('user_id', userId)
    .eq('ride_id', rideId);
  if (error) throw error;
}

export async function isActivityLiked(userId: string, rideId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('activity_likes')
    .select('ride_id')
    .eq('user_id', userId)
    .eq('ride_id', rideId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
