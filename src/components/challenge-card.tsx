// A challenge tile for the discover list: title, target, participant count, and
// (if joined) a progress bar.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatTarget, progressPercent } from '@/lib/challenges-core';
import type { ChallengeWithMine } from '@/lib/challenges';

const TYPE_ICON = {
  distance: 'bicycle-outline',
  elevation: 'trending-up-outline',
  rides: 'flag-outline',
} as const;

export function ChallengeCard({ c }: { c: ChallengeWithMine }) {
  const colors = useTheme();
  const pct = progressPercent(c.progress, c.target);
  return (
    <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
      <View style={styles.row}>
        <Ionicons name={TYPE_ICON[c.type]} size={20} color={colors.accent} />
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{c.title}</Text>
        {c.completed && <Ionicons name="trophy" size={18} color={colors.accent} />}
      </View>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Goal {formatTarget(c.type, c.target)} · {c.participantCount} joined
      </Text>
      {c.joined && (
        <View style={styles.progressWrap}>
          <View style={[styles.track, { backgroundColor: colors.backgroundSelected }]}>
            <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors.accent }]} />
          </View>
          <Text style={[styles.pct, { color: colors.textSecondary }]}>{Math.round(pct)}%</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1, fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13 },
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.one },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  pct: { fontSize: 12, fontWeight: '600', width: 38, textAlign: 'right' },
});
