// Completed-ride (activity) data access.
import { uploadActivityPhotos } from '@/lib/activity-photos';
import type { Database } from '@/lib/database.types';
import type { RecordedTrack, RideStats } from '@/lib/ride-stats';
import { recordSegmentEfforts } from '@/lib/segments';
import { supabase } from '@/lib/supabase';
import type { Vehicle } from '@/lib/types';

export type CompletedRide = Database['public']['Tables']['completed_rides']['Row'];

export type CreateRideInput = {
  userId: string;
  title: string;
  vehicle: Vehicle;
  startedAt: string;
  endedAt: string;
  track: RecordedTrack;
  stats: RideStats;
  photoUris: string[];
  isPublic: boolean;
};

export async function createCompletedRide(input: CreateRideInput): Promise<string> {
  const photos = await uploadActivityPhotos(input.userId, input.photoUris);
  const row = {
    user_id: input.userId,
    title: input.title,
    vehicle: input.vehicle,
    started_at: input.startedAt,
    ended_at: input.endedAt,
    duration_s: Math.round(input.stats.durationS),
    distance_m: input.stats.distanceM,
    ascent_m: input.stats.ascentM,
    descent_m: input.stats.descentM,
    avg_speed_mps: input.stats.avgSpeedMps,
    geometry: { coordinates: input.track.points.map((p) => ({ lng: p.lng, lat: p.lat })) },
    photos,
    is_public: input.isPublic,
  };
  const { data, error } = await supabase.from('completed_rides').insert(row).select('id').single();
  if (error) throw error;
  const rideId = (data as { id: string }).id;
  // Roll the new ride into any joined challenges (best-effort; never blocks saving).
  void supabase.rpc('recompute_challenge_progress', { p_user: input.userId });
  // Record segment efforts now — the timed track only exists here, not in storage.
  void recordSegmentEfforts(input.userId, rideId, input.track.points);
  return rideId;
}

export async function listMyActivities(userId: string): Promise<CompletedRide[]> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CompletedRide[];
}

export async function getActivity(id: string): Promise<CompletedRide | null> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as CompletedRide) ?? null;
}
