// Weekly friends leaderboard: me + everyone I follow, ranked by this week's
// distance, with prev/next week navigation. Data is public-read via the RPC.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Screen } from '@/components/ui/screen';
import { Radii, Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getFriendsLeaderboard } from '@/lib/leaderboard';
import {
  addWeeks, rankRiders, startOfWeek, weekLabel, type RankedRider,
} from '@/lib/leaderboard-core';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function Leaderboard() {
  const colors = useTheme();
  const { session } = useAuth();
  const myId = session?.user?.id;
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  const { data: rows, isLoading } = useQuery({
    queryKey: ['leaderboard', weekStart.toISOString()],
    queryFn: () => getFriendsLeaderboard(weekStart),
  });

  const ranked: RankedRider[] = rankRiders(rows ?? []);

  return (
    // ponytail: scroll={false} because we manage our own ScrollView below
    <Screen scroll={false}>
      <View style={styles.nav}>
        <Pressable onPress={() => setWeekStart((w) => addWeeks(w, -1))}
          style={({ pressed }: any) => [styles.navBtn, pressed && { opacity: StateOpacity.pressed }]}>
          <Text style={[styles.navArrow, { color: colors.accent }]}>‹</Text>
        </Pressable>
        <Text style={[styles.weekLabel, { color: colors.text }]}>{weekLabel(weekStart, new Date())}</Text>
        <Pressable onPress={() => setWeekStart((w) => addWeeks(w, 1))}
          style={({ pressed }: any) => [styles.navBtn, pressed && { opacity: StateOpacity.pressed }]}>
          <Text style={[styles.navArrow, { color: colors.accent }]}>›</Text>
        </Pressable>
      </View>

      {isLoading ? null : ranked.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            No rides logged this week — get out there 🚴
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {ranked.map((r) => {
            const mine = r.userId === myId;
            return (
              <View
                key={r.userId}
                style={[
                  styles.rowItem,
                  { backgroundColor: colors.backgroundElement, borderColor: mine ? colors.accent : colors.border },
                ]}
              >
                <Text style={[styles.rank, { color: colors.textSecondary }]}>{r.rank}</Text>
                <Avatar url={r.avatarUrl} name={r.name} size={36} />
                <View style={styles.rowMain}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                    {r.name}{mine ? ' (you)' : ''}
                  </Text>
                  <Text style={[styles.sub, { color: colors.textSecondary }]}>
                    {Math.round(metersToFeet(r.ascentM)).toLocaleString()} ft · {r.rides} ride{r.rides === 1 ? '' : 's'}
                  </Text>
                </View>
                <Text style={[styles.distance, { color: colors.text }]}>
                  {metersToMiles(r.distanceM).toFixed(1)} mi
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  navBtn: { padding: Spacing.two },
  navArrow: { fontSize: 28, fontWeight: '800' },
  weekLabel: { fontSize: 16, fontWeight: '700' },
  list: { padding: Spacing.three, gap: Spacing.two },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radii.md, padding: Spacing.two },
  rank: { width: 24, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  rowMain: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
  distance: { fontSize: 16, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
