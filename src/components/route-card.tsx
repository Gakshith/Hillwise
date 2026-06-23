// RouteCard: a ranked summary card for a single planned route, showing its
// rank, headline stat, and effort bucket/score.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { bucketColor, routeCardSummary } from '@/lib/route-summary';
import type { PlannedRoute } from '@/lib/types';

type RouteCardProps = {
  route: PlannedRoute;
  rank: number;
  onPress?: () => void;
};

const ACCENT = '#208AEF';

export function RouteCard({ route, rank, onPress }: RouteCardProps) {
  const colors = useTheme();
  const { stat, bucket, score } = routeCardSummary(route);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.backgroundElement },
        pressed && { opacity: 0.7 },
      ]}>
      <Text style={[styles.rank, { color: ACCENT }]}>#{rank}</Text>
      <Text style={[styles.stat, { color: colors.text }]}>{stat}</Text>
      <View style={styles.row}>
        <View style={[styles.pill, { backgroundColor: bucketColor(bucket) }]}>
          <Text style={styles.pillLabel}>{bucket}</Text>
        </View>
        <Text style={[styles.effort, { color: colors.textSecondary }]}>
          Effort {score}/100
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  rank: {
    fontSize: 12,
    fontWeight: '700',
  },
  stat: {
    fontSize: 16,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pill: {
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  pillLabel: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  effort: {
    fontSize: 13,
  },
});
