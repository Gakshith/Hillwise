// Challenge detail — goal, your progress, join/leave, and the leaderboard.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ChallengeLeaderboard } from '@/components/challenge-leaderboard';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { formatTarget, progressPercent } from '@/lib/challenges-core';
import { getChallenge, getLeaderboard, joinChallenge, leaveChallenge } from '@/lib/challenges';

export default function ChallengeDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const { data: challenge } = useQuery({
    queryKey: ['challenge', id],
    queryFn: () => getChallenge(id),
    enabled: !!id,
  });
  const { data: board = [] } = useQuery({
    queryKey: ['challenge-board', id],
    queryFn: () => getLeaderboard(id),
    enabled: !!id,
  });

  const mine = board.find((e) => e.userId === userId);
  const joined = !!mine;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['challenge-board', id] });
    queryClient.invalidateQueries({ queryKey: ['challenges'] });
  };
  const join = useMutation({ mutationFn: () => joinChallenge(id), onSuccess: refresh });
  const leave = useMutation({ mutationFn: () => leaveChallenge(id), onSuccess: refresh });

  if (!challenge) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;

  const pct = mine ? progressPercent(mine.progress, challenge.target) : 0;

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>{challenge.title}</Text>
      <Text style={[styles.goal, { color: colors.accent }]}>Goal: {formatTarget(challenge.type, challenge.target)}</Text>
      {challenge.description && (
        <Text style={[styles.desc, { color: colors.textSecondary }]}>{challenge.description}</Text>
      )}

      {joined && (
        <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Your progress</Text>
          <View style={[styles.track, { backgroundColor: colors.backgroundSelected }]}>
            <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors.accent }]} />
          </View>
          <Text style={[styles.label, { color: colors.text }]}>
            {formatTarget(challenge.type, mine.progress)} · {Math.round(pct)}%
            {mine.completed ? ' · Completed 🏆' : ''}
          </Text>
        </View>
      )}

      {joined ? (
        <Button label="Leave challenge" variant="secondary" loading={leave.isPending} onPress={() => leave.mutate()} />
      ) : (
        <Button label="Join challenge" loading={join.isPending} onPress={() => join.mutate()} />
      )}

      <Text style={[styles.section, { color: colors.textSecondary }]}>Leaderboard</Text>
      <ChallengeLeaderboard entries={board} type={challenge.type} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, fontWeight: '700' },
  goal: { fontSize: 15, fontWeight: '600', marginTop: Spacing.one },
  desc: { fontSize: 14, lineHeight: 20, marginTop: Spacing.one },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.two, marginVertical: Spacing.two },
  label: { fontSize: 13, fontWeight: '600' },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: Spacing.three, marginBottom: Spacing.one },
});
