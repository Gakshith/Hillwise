// Compact legend explaining the grade color scale on route maps.
import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { GREEN, YELLOW, ORANGE, RED } from '@/lib/route-gradient';

const ITEMS: { color: string; label: string }[] = [
  { color: GREEN, label: 'Flat' },
  { color: YELLOW, label: 'Slope' },
  { color: ORANGE, label: 'Climb' },
  { color: RED, label: 'Steep' },
];

export function RouteLegend() {
  const colors = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      {ITEMS.map((it) => (
        <View key={it.label} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: it.color }]} />
          <Text style={[styles.label, { color: colors.textSecondary }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { fontSize: 12 },
});
