// Activity detail: the full card plus every photo. Comments land in Phase 3.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { loadActivityMeta } from '@/lib/activity-meta';
import { useAuth } from '@/lib/auth';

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
  const { data: meta } = useQuery({
    queryKey: ['activity-meta', id],
    queryFn: () => loadActivityMeta(ride!, viewerId),
    enabled: !!ride,
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        {meta && <ActivityCard ride={ride} meta={meta} />}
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
