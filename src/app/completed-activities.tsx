// Completed activities — the rider's finished rides.
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listMyActivities } from '@/lib/activities';
import { useAuth } from '@/lib/auth';
import { metersToFeet, metersToMiles } from '@/lib/units';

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
        {rides?.map((r) => (
          <Link key={r.id} href={`/activity/${r.id}`} asChild>
            <Pressable style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{r.title}</Text>
              <Text style={{ color: colors.textSecondary }}>
                {metersToMiles(r.distance_m).toFixed(1)} mi · {Math.round(r.duration_s / 60)} min ·{' '}
                {Math.round(metersToFeet(r.ascent_m))} ft climb
              </Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  title: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.two, marginTop: Spacing.three },
  card: { borderRadius: 14, padding: Spacing.three, gap: 4 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
});
