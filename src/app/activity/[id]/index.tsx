// Activity detail: the full card (with wired actions) plus every photo.
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { ShareCard } from '@/components/share-card';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { loadActivityMeta } from '@/lib/activity-meta';
import { useAuth } from '@/lib/auth';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { createSegmentFromRide } from '@/lib/segments';
import { buildCardModel } from '@/lib/share-card-core';
import { shareCardImage } from '@/lib/share-image';
import { staticMapUrl } from '@/lib/static-map';

export default function ActivityDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? '';

  const cardRef = useRef<View>(null);

  const { data: ride, isLoading } = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivity(id),
    enabled: !!id,
  });

  // Same query key as ActivityCardLoader — hits the cache; adds no extra network call.
  const { data: meta } = useQuery({
    queryKey: ['activity-meta', id, viewerId],
    queryFn: () => loadActivityMeta(ride!, viewerId),
    enabled: !!ride,
  });

  // v1: the segment takes the ride's name and whole track; rename/crop is a later cut.
  const makeSegment = useMutation({
    mutationFn: () => {
      const points = ((ride!.geometry as { coordinates?: { lng: number; lat: number }[] })?.coordinates) ?? [];
      return createSegmentFromRide(viewerId, ride!.title, {
        id: ride!.id,
        distanceM: ride!.distance_m,
        ascentM: ride!.ascent_m,
        durationS: ride!.duration_s,
        points,
      });
    },
    onSuccess: (segmentId) => router.push(`/segment/${segmentId}`),
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  const coords = (ride.geometry as unknown as { coordinates?: { lng: number; lat: number }[] }).coordinates ?? [];
  const cardModel = buildCardModel(
    {
      title: ride.title,
      startedAt: ride.started_at,
      distanceM: ride.distance_m,
      durationS: ride.duration_s,
      ascentM: ride.ascent_m,
      avgSpeedMps: ride.avg_speed_mps,
      coords,
      riderName: meta?.authorName ?? null,
      riderUsername: null,
    },
    (c) => staticMapUrl(c, { token: MAPBOX_TOKEN, width: 360, height: 426, style: 'mapbox/dark-v11' }),
  );

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <ActivityCardLoader ride={ride} viewerId={viewerId} showFollow={ride.user_id !== viewerId} />
        <Button label="Share as image" variant="secondary" onPress={() => void shareCardImage(cardRef)} />
        {ride.user_id === viewerId && (
          <Button
            label="Create segment from this ride"
            variant="secondary"
            loading={makeSegment.isPending}
            onPress={() => makeSegment.mutate()}
          />
        )}
        {ride.photos.slice(1).map((u) => (
          <Image key={u} source={{ uri: u }} style={styles.photo} />
        ))}
      </ScrollView>
      {/* Offscreen share card (captured on demand) */}
      <View style={{ position: 'absolute', left: -9999, top: 0 }} pointerEvents="none">
        <ShareCard ref={cardRef} model={cardModel} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  photo: { width: '100%', height: 240, borderRadius: 12 },
});
