// Segments — browse climbs and chase course records.
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listSegments } from '@/lib/segments';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function Segments() {
  const colors = useTheme();
  const { data: segments = [], isLoading } = useQuery({ queryKey: ['segments'], queryFn: listSegments });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Segments</Text>
      {!isLoading && segments.length === 0 && (
        <Text style={{ color: colors.textSecondary }}>
          No segments yet. Open a completed activity and tap "Create segment".
        </Text>
      )}
      <View style={styles.list}>
        {segments.map((s) => (
          <Card key={s.id} onPress={() => router.push(`/segment/${s.id}`)} elevation="sm" style={styles.row}>
            <Ionicons name="trending-up-outline" size={20} color={colors.accent} />
            <View style={styles.body}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{s.name}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {metersToMiles(s.distanceM).toFixed(1)} mi · {Math.round(metersToFeet(s.ascentM)).toLocaleString()} ft
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  list: { gap: Spacing.two, marginTop: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13 },
});
