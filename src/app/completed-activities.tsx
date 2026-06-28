// Completed activities — the rider's finished rides, as activity cards.
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CompletedRide, listMyActivities } from '@/lib/activities';
import { loadActivityMeta } from '@/lib/activity-meta';
import { useAuth } from '@/lib/auth';

function ActivityCardLoader({ ride, viewerId }: { ride: CompletedRide; viewerId: string }) {
  const { data: meta } = useQuery({
    queryKey: ['activity-meta', ride.id],
    queryFn: () => loadActivityMeta(ride, viewerId),
  });
  if (!meta) return null;
  return <ActivityCard ride={ride} meta={meta} onPress={() => router.push(`/activity/${ride.id}`)} />;
}

export default function CompletedActivities() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: rides, isLoading } = useQuery({
    queryKey: ['my-activities', userId],
    queryFn: () => listMyActivities(userId as string),
    enabled: !!userId,
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Completed activities</Text>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!rides || rides.length === 0) && (
        <View style={styles.empty}>
          <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
          <Text style={[styles.title, { color: colors.text }]}>No activities yet</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Finish a ride in follow mode and it will show up here.
          </Text>
        </View>
      )}

      <View style={styles.list}>
        {userId && rides?.map((r) => <ActivityCardLoader key={r.id} ride={r} viewerId={userId} />)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  title: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.three, marginTop: Spacing.three },
});
