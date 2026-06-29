// Segment detail — stats, KOM/QOM, and the full effort leaderboard.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { SegmentLeaderboard } from '@/components/segment-leaderboard';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getSegment, getSegmentLeaderboard } from '@/lib/segments';
import { formatElapsed } from '@/lib/segments-core';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function SegmentDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: segment } = useQuery({ queryKey: ['segment', id], queryFn: () => getSegment(id), enabled: !!id });
  const { data: board = [] } = useQuery({
    queryKey: ['segment-board', id],
    queryFn: () => getSegmentLeaderboard(id),
    enabled: !!id,
  });

  if (!segment) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;

  const kom = board[0];
  const mine = board.find((r) => r.userId === userId);

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>{segment.name}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {metersToMiles(segment.distanceM).toFixed(1)} mi · {Math.round(metersToFeet(segment.ascentM)).toLocaleString()} ft climb
      </Text>

      <View style={styles.cards}>
        <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>🏆 Course record</Text>
          <Text style={[styles.value, { color: colors.text }]}>{kom ? formatElapsed(kom.bestS) : '—'}</Text>
          {kom && <Text style={[styles.sub, { color: colors.textSecondary }]}>{kom.name ?? 'Rider'}</Text>}
        </View>
        <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Your best</Text>
          <Text style={[styles.value, { color: colors.text }]}>{mine ? formatElapsed(mine.bestS) : '—'}</Text>
        </View>
      </View>

      <Text style={[styles.section, { color: colors.textSecondary }]}>Leaderboard</Text>
      <SegmentLeaderboard rows={board} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, fontWeight: '700' },
  meta: { fontSize: 14, marginTop: Spacing.one },
  cards: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.three },
  card: { flex: 1, borderRadius: 14, padding: Spacing.three, gap: Spacing.half },
  label: { fontSize: 13 },
  value: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sub: { fontSize: 13 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: Spacing.three, marginBottom: Spacing.one },
});
