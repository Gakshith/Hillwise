// Challenges — discover joinable goals and track your progress.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChallengeCard } from '@/components/challenge-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { listChallenges } from '@/lib/challenges';

export default function Challenges() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: challenges = [], isLoading } = useQuery({
    queryKey: ['challenges', userId],
    queryFn: () => listChallenges(userId),
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Challenges</Text>
      {!isLoading && challenges.length === 0 && (
        <Text style={{ color: colors.textSecondary }}>No challenges yet. Check back soon.</Text>
      )}
      <View style={styles.list}>
        {challenges.map((c) => (
          <Pressable key={c.id} onPress={() => router.push(`/challenge/${c.id}`)}>
            <ChallengeCard c={c} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  list: { gap: Spacing.two, marginTop: Spacing.two },
});
