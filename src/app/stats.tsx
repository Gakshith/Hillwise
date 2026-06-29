// Your Stats — training-log dashboard over recorded rides: period totals,
// all-time personal records, and a current weekly streak.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StatCard } from '@/components/stat-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  formatDuration,
  getRideDates,
  getRiderStats,
  type StatsPeriod,
  weekStreak,
} from '@/lib/stats';
import { metersToFeet, metersToMiles } from '@/lib/units';

const PERIODS: { key: StatsPeriod; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
];

const miles = (m: number) => `${metersToMiles(m).toFixed(1)} mi`;
const feet = (m: number) => `${Math.round(metersToFeet(m)).toLocaleString()} ft`;

export default function Stats() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [period, setPeriod] = useState<StatsPeriod>('week');

  const { data: stats } = useQuery({
    queryKey: ['rider-stats', userId, period],
    queryFn: () => getRiderStats(userId as string, period),
    enabled: !!userId,
  });

  const { data: streak = 0 } = useQuery({
    queryKey: ['rider-streak', userId],
    queryFn: async () => weekStreak(await getRideDates(userId as string)),
    enabled: !!userId,
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Your Stats</Text>

      <View style={styles.tabs}>
        {PERIODS.map((p) => {
          const active = p.key === period;
          return (
            <Pressable
              key={p.key}
              onPress={() => setPeriod(p.key)}
              style={[
                styles.tab,
                { borderColor: colors.border },
                active && { backgroundColor: colors.accent, borderColor: colors.accent },
              ]}>
              <Text style={{ color: active ? colors.accentText : colors.textSecondary, fontWeight: '600' }}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.grid}>
        <StatCard label="Distance" value={miles(stats?.distanceM ?? 0)} icon="bicycle-outline" />
        <StatCard label="Climbing" value={feet(stats?.ascentM ?? 0)} icon="trending-up-outline" />
        <StatCard label="Moving time" value={formatDuration(stats?.durationS ?? 0)} icon="time-outline" />
        <StatCard label="Rides" value={String(stats?.rideCount ?? 0)} icon="flag-outline" />
      </View>

      <Text style={[styles.section, { color: colors.textSecondary }]}>Personal records</Text>
      <View style={styles.grid}>
        <StatCard label="Longest ride" value={miles(stats?.prDistanceM ?? 0)} icon="trophy-outline" />
        <StatCard label="Biggest climb" value={feet(stats?.prAscentM ?? 0)} icon="trophy-outline" />
      </View>

      <Text style={[styles.section, { color: colors.textSecondary }]}>Streak</Text>
      <StatCard
        label={streak === 1 ? 'week in a row' : 'weeks in a row'}
        value={`🔥 ${streak}`}
        icon="flame-outline"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: Spacing.two, marginVertical: Spacing.two },
  tab: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: Spacing.three, marginBottom: Spacing.one },
});
