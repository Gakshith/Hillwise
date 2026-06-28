// Activity detail: the full card (with wired actions) plus every photo.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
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

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <ActivityCardLoader ride={ride} viewerId={viewerId} showFollow={ride.user_id !== viewerId} />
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
