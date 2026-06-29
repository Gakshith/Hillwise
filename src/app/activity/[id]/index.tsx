// Activity detail: the full card (with wired actions) plus every photo.
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { useAuth } from '@/lib/auth';
import { createSegmentFromRide } from '@/lib/segments';

export default function ActivityDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? '';

  const { data: ride, isLoading } = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivity(id),
    enabled: !!id,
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

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <ActivityCardLoader ride={ride} viewerId={viewerId} showFollow={ride.user_id !== viewerId} />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  photo: { width: '100%', height: 240, borderRadius: 12 },
});
