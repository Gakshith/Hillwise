// Activity detail (Phase 1: map + stats + photos). Cards/comments land in later phases.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import type { LngLat } from '@/lib/types';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function ActivityDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: ride, isLoading } = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivity(id),
    enabled: !!id,
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  const coords = ((ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates) ?? [];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
        {coords.length > 1 && <RouteMap coordinates={coords} profile={[]} />}
        <View style={styles.stats}>
          <Stat label="Distance" value={`${metersToMiles(ride.distance_m).toFixed(1)} mi`} colors={colors} />
          <Stat label="Time" value={`${Math.round(ride.duration_s / 60)} min`} colors={colors} />
          <Stat label="Ascent" value={`${Math.round(metersToFeet(ride.ascent_m))} ft`} colors={colors} />
          <Stat label="Descent" value={`${Math.round(metersToFeet(ride.descent_m))} ft`} colors={colors} />
        </View>
        {ride.photos.map((u) => (
          <Image key={u} source={{ uri: u }} style={styles.photo} />
        ))}
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  title: { fontSize: 22, fontWeight: '700' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', gap: Spacing.two },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  photo: { width: '100%', height: 220, borderRadius: 12 },
});
