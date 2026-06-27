// A ride summary card for the feed.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatStartAt, formatTimeRange, spotsLeft } from '@/lib/ride-state';
import type { Ride } from '@/lib/ride-types';

export function RideCard({ ride, onPress }: { ride: Ride; onPress: () => void }) {
  const colors = useTheme();
  const cap = ride.capacity;
  const going = `${ride.goingCount}${cap !== null ? `/${cap}` : ''} going`;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
      {ride.endAt && (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {formatTimeRange(ride.startAt, ride.endAt)}
        </Text>
      )}
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{ride.meetLabel}</Text>
      <View style={styles.row}>
        <Text style={[styles.badge, { color: colors.accent }]}>{ride.vehicle}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>{going}</Text>
        {spotsLeft(ride) === 0 && (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>· full (waitlist)</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: 4 },
  title: { fontSize: 17, fontWeight: '700' },
  meta: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  badge: { fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
});
