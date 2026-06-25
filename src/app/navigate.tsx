// Navigate (follow mode): full-screen interactive map that tracks the rider's live
// location along the active route, with remaining distance / climb / ETA.

import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ionicons } from '@expo/vector-icons';

import { NavMap } from '@/components/nav-map';
import { RouteLegend } from '@/components/route-legend';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWatchLocation } from '@/hooks/use-watch-location';
import { getActiveRoute } from '@/lib/active-route';
import { isMapboxConfigured } from '@/lib/mapbox';
import { progressAlongRoute, remainingAscentM } from '@/lib/nav-progress';
import { advanceAlong } from '@/lib/sim-position';
import type { LngLat } from '@/lib/types';
import { metersToFeet, metersToMiles } from '@/lib/units';

function formatEta(seconds: number): string {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export default function Navigate() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const route = getActiveRoute();
  const realPosition = useWatchLocation();
  const [followKey, setFollowKey] = useState(0);
  const [simulate, setSimulate] = useState(false);
  const [simPos, setSimPos] = useState<LngLat | null>(null);
  // Real GPS never moves on a desktop browser, so offer a movement simulator in
  // dev / demo mode to verify follow mode end-to-end.
  const showSim = __DEV__ || !isMapboxConfigured;

  useEffect(() => {
    if (!simulate || !route) {
      setSimPos(null);
      return;
    }
    const start = Date.now();
    const SPEED = 8; // m/s
    const id = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      setSimPos(advanceAlong(route.geometry.coordinates, elapsed * SPEED));
    }, 1000);
    return () => clearInterval(id);
  }, [simulate, route]);

  const position = simulate ? simPos : realPosition;

  const stats = useMemo(() => {
    if (!route) return null;
    const total = route.geometry.distanceM;
    const remainingM =
      position && route.geometry.coordinates.length > 1
        ? progressAlongRoute(route.geometry.coordinates, position).remainingM
        : total;
    const covered = Math.max(0, total - remainingM);
    const climbM = remainingAscentM(route.profile, covered);
    const etaS = total > 0 ? route.geometry.durationS * (remainingM / total) : 0;
    return {
      miles: metersToMiles(remainingM).toFixed(1),
      feet: Math.round(metersToFeet(climbM)),
      eta: formatEta(etaS),
    };
  }, [route, position]);

  if (!route || !stats) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <Text style={[styles.emptyText, { color: colors.text }]}>
          No active route. Plan a ride first.
        </Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <NavMap
        coordinates={route.geometry.coordinates}
        position={position}
        followKey={followKey}
        profile={route.profile}
        distanceM={route.geometry.distanceM}
      />

      {/* Recenter */}
      <Pressable
        onPress={() => setFollowKey((k) => k + 1)}
        style={[
          styles.recenter,
          { top: insets.top + Spacing.three, backgroundColor: colors.backgroundElement },
        ]}
        accessibilityLabel="Recenter map">
        <Ionicons name="locate" size={22} color={colors.accent} />
      </Pressable>

      {/* Simulate movement (dev / demo) so the live dot can be verified on desktop */}
      {showSim && (
        <Pressable
          onPress={() => setSimulate((s) => !s)}
          style={[
            styles.recenter,
            { top: insets.top + Spacing.three + 52, backgroundColor: colors.backgroundElement },
          ]}
          accessibilityLabel={simulate ? 'Stop simulating movement' : 'Simulate movement'}>
          <Ionicons name={simulate ? 'pause' : 'play'} size={20} color={colors.accent} />
        </Pressable>
      )}

      {/* Grade color legend */}
      <View style={[styles.legend, { bottom: insets.bottom + 180 }]}>
        <RouteLegend />
      </View>

      {/* Live stats + stop */}
      <View
        style={[
          styles.panel,
          {
            paddingBottom: insets.bottom + Spacing.three,
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
          },
        ]}>
        <View style={styles.statsRow}>
          <Stat label="Remaining" value={`${stats.miles} mi`} colors={colors} />
          <Stat label="Climb left" value={`${stats.feet} ft`} colors={colors} />
          <Stat label="ETA" value={stats.eta} colors={colors} />
        </View>
        {!position && (
          <Text style={[styles.locating, { color: colors.textSecondary }]}>
            Locating you…
          </Text>
        )}
        <Button label="Stop" variant="secondary" onPress={() => router.back()} />
      </View>
    </View>
  );
}

function Stat({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  emptyText: { fontSize: 16 },
  recenter: {
    position: 'absolute',
    right: Spacing.three,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { position: 'absolute', left: Spacing.three },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.three,
  },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', gap: Spacing.one },
  statValue: { fontSize: 22, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  locating: { fontSize: 13, textAlign: 'center' },
});
