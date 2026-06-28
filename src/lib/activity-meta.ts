// Resolves the display metadata for an activity card: author, a lazily
// reverse-geocoded location label, and like/comment counts.
import type { CompletedRide } from '@/lib/activities';
import { reverseGeocode } from '@/lib/mapbox';
import { getMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import type { LngLat } from '@/lib/types';

export type ActivityMeta = {
  authorName: string;
  avatarUrl: string | null;
  locationLabel: string | null;
  likeCount: number;
  commentCount: number;
  isOwn: boolean;
};

async function countFor(table: 'activity_likes' | 'activity_comments', rideId: string): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq('ride_id', rideId);
  if (error) throw error;
  return count ?? 0;
}

export async function loadActivityMeta(ride: CompletedRide, viewerId: string): Promise<ActivityMeta> {
  const profile = await getMyProfile(ride.user_id);
  const authorName = profile?.fullName ?? profile?.username ?? 'Rider';

  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  let locationLabel: string | null = null;
  if (coords.length > 0) {
    try {
      const place = await reverseGeocode(coords[0]);
      locationLabel = place?.label ?? null;
    } catch {
      locationLabel = null;
    }
  }

  const [likeCount, commentCount] = await Promise.all([
    countFor('activity_likes', ride.id),
    countFor('activity_comments', ride.id),
  ]);

  return {
    authorName,
    avatarUrl: profile?.avatarUrl ?? null,
    locationLabel,
    likeCount,
    commentCount,
    isOwn: ride.user_id === viewerId,
  };
}
