// Ranked participant list for a challenge detail screen.
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ChallengeType } from '@/lib/challenges-core';
import { formatTarget, rankParticipants } from '@/lib/challenges-core';
import type { LeaderboardEntry } from '@/lib/challenges';

export function ChallengeLeaderboard({
  entries,
  type,
}: {
  entries: LeaderboardEntry[];
  type: ChallengeType;
}) {
  const colors = useTheme();
  const ranked = rankParticipants(entries.map((e) => ({ userId: e.userId, progress: e.progress })));
  const byId = new Map(entries.map((e) => [e.userId, e]));

  if (entries.length === 0) {
    return <Text style={{ color: colors.textSecondary }}>No riders yet — be the first to join.</Text>;
  }

  return (
    <View style={styles.list}>
      {ranked.map((r) => {
        const e = byId.get(r.userId)!;
        return (
          <View key={r.userId} style={[styles.row, { borderBottomColor: colors.border }]}>
            <Text style={[styles.rank, { color: colors.textSecondary }]}>{r.rank}</Text>
            <Avatar url={e.avatarUrl} name={e.name} size={32} />
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {e.name ?? 'Rider'}
            </Text>
            <Text style={[styles.value, { color: e.completed ? colors.accent : colors.textSecondary }]}>
              {formatTarget(type, e.progress)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rank: { width: 24, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  name: { flex: 1, fontSize: 15, fontWeight: '500' },
  value: { fontSize: 14, fontWeight: '600' },
});
