// Bookmark (save) rides data access.
import { supabase } from '@/lib/supabase';

export async function saveRide(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase.from('saved_rides').insert({ user_id: userId, ride_id: rideId });
  if (error) throw error;
}

export async function unsaveRide(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_rides')
    .delete()
    .eq('user_id', userId)
    .eq('ride_id', rideId);
  if (error) throw error;
}

export async function isRideSaved(userId: string, rideId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('saved_rides')
    .select('ride_id')
    .eq('user_id', userId)
    .eq('ride_id', rideId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
