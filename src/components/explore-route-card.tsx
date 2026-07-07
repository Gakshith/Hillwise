import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Elevation, Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import { staticMapUrl } from '@/lib/static-map';
import type { ExploreRoute } from '@/lib/explore';
import type { LngLat } from '@/lib/types';

const BADGE: Record<string, string> = { Easy: '#4f8f3a', Moderate: '#c9772b', Hard: '#b23a3a' };

function hm(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} h`;
}

export function ExploreRouteCard({
  route,
  onPress,
  onHover,
}: {
  route: ExploreRoute;
  onPress: () => void;
  onHover?: (id: string | null) => void;
}) {
  const colors = useTheme();
  const coords = (route.geometry?.coordinates ?? []) as LngLat[];
  const thumb =
    isMapboxConfigured && coords.length
      ? staticMapUrl(coords, { token: MAPBOX_TOKEN, width: 160, height: 160 })
      : undefined;

  // ponytail: keep Pressable (not Card) — onHoverIn/onHoverOut drive map pin highlight,
  // a side-effect Card doesn't forward. Tokenize radius/elevation/typography instead.
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => onHover?.(route.id)}
      onHoverOut={() => onHover?.(null)}
      style={({ pressed, hovered }: any) => [
        styles.card,
        { backgroundColor: colors.backgroundElement },
        hovered && { ...Elevation.md },
        pressed && { opacity: StateOpacity.pressed },
      ]}>
      <Image source={thumb ? { uri: thumb } : undefined} style={styles.thumb} contentFit="cover" />
      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: BADGE[route.difficulty] }]}>
          <Text style={styles.badgeText}>{route.difficulty}</Text>
        </View>
        <View style={styles.meta}>
          {route.rating != null && (
            <View style={styles.metaItem}>
              <Ionicons name="star" size={13} color="#e6a700" />
              <Text style={[styles.metaText, { color: colors.text }]}>{route.rating.toFixed(1)}</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <Ionicons name="people" size={13} color={colors.textSecondary} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {route.completedCount}
            </Text>
          </View>
        </View>
        <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
          {route.name}
        </Text>
        <View style={styles.statsRow}>
          <Text style={[styles.stats, { color: colors.textSecondary }]}>{hm(route.durationMin)}</Text>
          <Text style={[styles.stats, { color: colors.textSecondary }]}>
            · {route.distanceMi.toFixed(2)} mi ·
          </Text>
          <Ionicons name="trending-up" size={13} color={colors.textSecondary} />
          <Text style={[styles.stats, { color: colors.textSecondary }]}>
            {Math.round(route.ascentM / 0.3048)} ft
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.one,
    borderRadius: Radii.md,
    ...Elevation.sm,
  },
  thumb: { width: 80, height: 80, borderRadius: Radii.sm, backgroundColor: '#ddd' },
  body: { flex: 1, gap: 2 },
  badge: { alignSelf: 'flex-start', borderRadius: Radii.sm, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { color: '#fff', ...Typography.caption, fontWeight: '700' },
  meta: { flexDirection: 'row', gap: 12, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { ...Typography.caption, fontWeight: '600' },
  name: { ...Typography.body, fontWeight: '700', marginTop: 2 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  stats: { ...Typography.caption },
});
