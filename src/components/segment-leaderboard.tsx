// Ranked effort list for a segment. #1 wears the KOM/QOM crown.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SegmentLeaderRow } from '@/lib/segments';
import { formatElapsed } from '@/lib/segments-core';

export function SegmentLeaderboard({ rows }: { rows: SegmentLeaderRow[] }) {
  const colors = useTheme();
  if (rows.length === 0) {
    return <Text style={{ color: colors.textSecondary }}>No efforts yet — ride it to set the time.</Text>;
  }
  // rows arrive sorted fastest-first from the RPC.
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.userId} style={[styles.row, { borderBottomColor: colors.border }]}>
          {i === 0 ? (
            <Ionicons name="trophy" size={18} color={colors.accent} style={styles.rankIcon} />
          ) : (
            <Text style={[styles.rank, { color: colors.textSecondary }]}>{i + 1}</Text>
          )}
          <Avatar url={r.avatarUrl} name={r.name} size={32} />
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{r.name ?? 'Rider'}</Text>
          <Text style={[styles.time, { color: i === 0 ? colors.accent : colors.text }]}>
            {formatElapsed(r.bestS)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rank: { width: 24, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  rankIcon: { width: 24, textAlign: 'center' },
  name: { flex: 1, fontSize: 15, fontWeight: '500' },
  time: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
