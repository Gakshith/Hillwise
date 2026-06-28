// Loads activity meta and wires the card's like / comment / share / follow actions.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Platform, Share } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import type { CompletedRide } from '@/lib/activities';
import { isActivityLiked, likeActivity, unlikeActivity } from '@/lib/activity-likes';
import { loadActivityMeta } from '@/lib/activity-meta';
import { followUser } from '@/lib/follows';

async function shareActivity(rideId: string, title: string) {
  const url = Linking.createURL(`/activity/${rideId}`);
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav?.share) await nav.share({ title, url }).catch(() => {});
    else if (nav?.clipboard) await nav.clipboard.writeText(url);
    return;
  }
  await Share.share({ message: `${title} — ${url}`, url });
}

export function ActivityCardLoader({
  ride, viewerId, showFollow,
}: { ride: CompletedRide; viewerId: string; showFollow?: boolean }) {
  const queryClient = useQueryClient();

  const { data: meta } = useQuery({
    queryKey: ['activity-meta', ride.id, viewerId],
    queryFn: () => loadActivityMeta(ride, viewerId),
  });

  const likeMutation = useMutation({
    mutationFn: async () => {
      const liked = await isActivityLiked(viewerId, ride.id);
      return liked ? unlikeActivity(viewerId, ride.id) : likeActivity(viewerId, ride.id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['activity-meta', ride.id, viewerId] }),
  });

  const followMutation = useMutation({
    mutationFn: () => followUser(viewerId, ride.user_id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['activity-meta', ride.id, viewerId] }),
  });

  if (!meta) return null;

  return (
    <ActivityCard
      ride={ride}
      meta={meta}
      liked={meta.liked}
      showFollow={showFollow && !meta.following}
      onPress={() => router.push(`/activity/${ride.id}`)}
      onLike={() => likeMutation.mutate()}
      onComment={() => router.push(`/activity/${ride.id}/comments`)}
      onShare={() => void shareActivity(ride.id, ride.title)}
      onFollow={() => followMutation.mutate()}
    />
  );
}
