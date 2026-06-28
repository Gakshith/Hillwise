// Route detail: loads a saved route by id and redraws its map, elevation graph,
// and effort stats from the persisted geometry + profile.

import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ElevationGraph } from '@/components/elevation-graph';
import { RouteActions } from '@/components/route-actions';
import { RouteLegend } from '@/components/route-legend';
import { RouteMap } from '@/components/route-map';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setActiveRoute } from '@/lib/active-route';
import { bucketColor } from '@/lib/route-summary';
import { getSavedRoute } from '@/lib/routes';
import { savedRouteSummary } from '@/lib/saved-route-view';
import type { EffortBucket, ElevationSample, RouteGeometry } from '@/lib/types';

export default function RouteDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data: row, isLoading } = useQuery({
    queryKey: ['saved-route', id],
    queryFn: () => getSavedRoute(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Loading…</Text>
      </Screen>
    );
  }

  if (!row) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Route not found.</Text>
      </Screen>
    );
  }

  const s = savedRouteSummary(row);
  const geometry = row.geometry as unknown as RouteGeometry;
  const profile = (row.profile as unknown as ElevationSample[] | null) ?? [];

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>{s.title}</Text>
      <View style={styles.meta}>
        <View style={[styles.pill, { backgroundColor: bucketColor(s.bucket) }]}>
          <Text style={styles.pillText}>{s.bucket}</Text>
        </View>
        <Text style={{ color: colors.textSecondary }}>
          {s.stat} · Effort {s.score}/100 · {row.vehicle}
        </Text>
      </View>

      <RouteMap coordinates={geometry?.coordinates ?? []} profile={profile} />
      {profile.length > 0 && (
        <>
          <RouteLegend />
          <ElevationGraph samples={profile} />
        </>
      )}

      <RouteActions routeId={row.id} title={s.title} ownerId={row.user_id} />

      <Button
        label="Start"
        onPress={() => {
          setActiveRoute({
            geometry,
            profile,
            effort: {
              score: row.effort_score,
              bucket: row.effort_bucket as EffortBucket,
              stats: {
                distanceM: row.distance_m,
                ascentM: row.ascent_m,
                descentM: row.descent_m,
                maxGrade: 0,
                avgGrade: 0,
              },
            },
          });
          router.push('/navigate');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  pill: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
