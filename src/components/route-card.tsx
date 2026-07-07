// RouteCard: a ranked summary card for a single planned route, showing its
// rank, headline stat, and effort bucket/score.

import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Radii, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { bucketColor, routeCardSummary } from '@/lib/route-summary';
import type { PlannedRoute } from '@/lib/types';

type RouteCardProps = {
  route: PlannedRoute;
  rank: number;
  onPress?: () => void;
};


export function RouteCard({ route, rank, onPress }: RouteCardProps) {
  const colors = useTheme();
  const { stat, bucket, score } = routeCardSummary(route);

  return (
    <Card onPress={onPress} elevation="sm" style={styles.card}>
      <Text style={[styles.rank, { color: colors.accent }]}>#{rank}</Text>
      <Text style={[styles.stat, { color: colors.text }]}>{stat}</Text>
      <View style={styles.row}>
        <View style={[styles.pill, { backgroundColor: bucketColor(bucket) }]}>
          <Text style={styles.pillLabel}>{bucket}</Text>
        </View>
        <Text style={[styles.effort, { color: colors.textSecondary }]}>
          Effort {score}/100
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // ponytail: Card supplies borderRadius+bg+elevation; override padding/gap only
  card: { gap: Spacing.two },
  rank: { ...Typography.caption, fontWeight: '700' },
  stat: { ...Typography.label, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pill: { borderRadius: Radii.sm, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
  pillLabel: { color: '#ffffff', ...Typography.caption, fontWeight: '700' },
  effort: { ...Typography.caption, fontSize: 13 },
});
