// Rich ride card for the feed: a route-map cover (when a route is attached),
// title, time, meeting point, and a stats row (distance/climb/effort + going).
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatStartAt, formatTimeRange, spotsLeft } from '@/lib/ride-state';
import type { Ride } from '@/lib/ride-types';
import { bucketColor } from '@/lib/route-summary';
import { formatStat, metersToMiles } from '@/lib/units';

const VEHICLE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  bike: 'bicycle',
  ebike: 'bicycle',
  scooter: 'bicycle',
  walk: 'walk',
  car: 'car',
};

export function RideCard({
  ride,
  onPress,
  distanceM,
}: {
  ride: Ride;
  onPress: () => void;
  distanceM?: number;
}) {
  const colors = useTheme();
  const cap = ride.capacity;
  const going = `${ride.goingCount}${cap !== null ? `/${cap}` : ''} going`;
  const route = ride.route;
  const away = distanceM !== undefined ? `${metersToMiles(distanceM).toFixed(1)} mi away` : null;

  return (
    <Card onPress={onPress} elevation="sm" style={styles.card}>
      {route ? (
        <View style={styles.cover}>
          <RouteMap coordinates={route.coordinates} profile={route.profile} height={150} />
        </View>
      ) : (
        <View style={[styles.coverFallback, { backgroundColor: colors.background }]}>
          <Ionicons
            name={VEHICLE_ICON[ride.vehicle] ?? 'bicycle'}
            size={40}
            color={colors.textSecondary}
          />
        </View>
      )}

      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {formatStartAt(ride.startAt)}
          {ride.endAt ? ` · ${formatTimeRange(ride.startAt, ride.endAt)}` : ''}
        </Text>
        <View style={styles.meetRow}>
          <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
            {ride.meetLabel}
          </Text>
        </View>

        <View style={styles.stats}>
          <View style={[styles.chip, { backgroundColor: colors.background }]}>
            <Text style={[styles.chipText, { color: colors.text }]}>{ride.vehicle}</Text>
          </View>
          {route && (
            <>
              <View style={[styles.chip, { backgroundColor: colors.background }]}>
                <Text style={[styles.chipText, { color: colors.text }]}>
                  {formatStat(route.distanceM, route.ascentM)}
                </Text>
              </View>
              <View style={[styles.chip, { backgroundColor: bucketColor(route.effortBucket) }]}>
                <Text style={styles.chipTextOnColor}>{route.effortBucket}</Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.footer}>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{going}</Text>
          {spotsLeft(ride) === 0 && (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>· full (waitlist)</Text>
          )}
          {away && <Text style={[styles.meta, { color: colors.accent }]}>· {away}</Text>}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // ponytail: Card handles borderRadius+elevation; overflow:hidden keeps map clipped inside radius
  card: { padding: 0, overflow: 'hidden' },
  cover: { width: '100%' },
  coverFallback: { width: '100%', height: 110, alignItems: 'center', justifyContent: 'center' },
  body: { padding: Spacing.three, gap: 4 },
  title: { fontSize: 18, fontWeight: '700' },
  meta: { fontSize: 13, flexShrink: 1 },
  meetRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, marginTop: Spacing.one },
  chip: { paddingHorizontal: Spacing.two, paddingVertical: 3, borderRadius: Radii.pill },
  chipText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  chipTextOnColor: { fontSize: 12, fontWeight: '700', color: '#ffffff', textTransform: 'capitalize' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, marginTop: Spacing.one },
});
