// Explore: full-bleed map with a floating Routes panel (web) / bottom sheet (mobile),
// listing public routes near the user's location. The A→B planner lives at /plan.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { CollectionsCarousel } from '@/components/collections-carousel';
import { ExploreMap } from '@/components/explore-map';
import { ExploreRouteCard } from '@/components/explore-route-card';
import { FilterChips } from '@/components/filter-chips';
import { Pagination } from '@/components/pagination';
import { useTheme } from '@/hooks/use-theme';
import { getCurrentLocation } from '@/lib/location';
import { listCollectionsNearby, listPublicRoutes, type ExploreFilters } from '@/lib/explore';
import type { LngLat } from '@/lib/types';

const SF: LngLat = { lng: -122.4194, lat: 37.7749 };
const PAGE_SIZE = 12;

export default function Explore() {
  const colors = useTheme();
  // Tab screens don't get viewport height on web, collapsing this full-bleed flex
  // layout to 0. Pin an explicit height so the map + panels size correctly.
  const { height: winH } = useWindowDimensions();
  const [center, setCenter] = useState<LngLat>(SF);
  const [radiusMi, setRadiusMi] = useState(19);
  const [filters, setFilters] = useState<ExploreFilters>({});
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tapTip, setTapTip] = useState(true);

  const onFilters = (next: { radiusMi: number; filters: ExploreFilters }) => {
    setRadiusMi(next.radiusMi);
    setFilters(next.filters);
    setPage(0);
  };

  useEffect(() => {
    getCurrentLocation().then((p) => p && setCenter(p));
  }, []);

  const { data } = useQuery({
    queryKey: ['explore', center, radiusMi, filters, page],
    queryFn: () => listPublicRoutes({ near: center, radiusMi, filters, page, pageSize: PAGE_SIZE }),
  });

  const routes = data?.items ?? [];

  const { data: collections } = useQuery({
    queryKey: ['collections', center],
    queryFn: () => listCollectionsNearby(center),
  });

  const panel = (
    <View style={[styles.panel, { backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.title, { color: colors.text }]}>Routes</Text>
      {Platform.OS !== 'web' && (
        <FilterChips
          radiusMi={radiusMi}
          filters={filters}
          onChange={onFilters}
          onPlanNew={() => router.push('/plan')}
        />
      )}
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {data
          ? `${data.total === 0 ? 0 : page * PAGE_SIZE + 1}-${Math.min(
              data.total,
              (page + 1) * PAGE_SIZE,
            )} of ${data.total}+ routes`
          : '…'}
      </Text>
      <ScrollView style={styles.list} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
        {routes.length === 0 ? (
          <Text style={{ color: colors.textSecondary, padding: 16 }}>
            No routes nearby. Try a wider radius or tap “Plan New”.
          </Text>
        ) : (
          routes.map((r) => (
            <ExploreRouteCard
              key={r.id}
              route={r}
              onHover={setSelectedId}
              onPress={() => router.push(`/route/${r.id}`)}
            />
          ))
        )}
        <CollectionsCarousel items={collections ?? []} />
      </ScrollView>
      {data && (
        <Pagination
          current={page}
          total={data.total}
          pageSize={PAGE_SIZE}
          pageCount={data.pageCount}
          onChange={setPage}
        />
      )}
    </View>
  );

  return (
    <View style={[styles.fill, Platform.OS === 'web' && { height: winH }]}>
      <ExploreMap
        center={center}
        radiusMi={radiusMi}
        routes={routes}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onMapClick={(p) => {
          setCenter(p);
          setPage(0);
          setTapTip(false);
        }}
      />
      {tapTip && (
        <View style={[styles.tapTip, { backgroundColor: colors.backgroundElement }]}>
          <Text style={{ color: colors.text, fontSize: 13 }}>
            Tip: Tap on the map to see routes starting from that location.
          </Text>
        </View>
      )}
      {Platform.OS === 'web' && (
        <View style={styles.webTopBar}>
          <FilterChips
            radiusMi={radiusMi}
            filters={filters}
            onChange={onFilters}
            onPlanNew={() => router.push('/plan')}
          />
        </View>
      )}
      {Platform.OS === 'web' ? (
        <View style={styles.webPanelWrap}>{panel}</View>
      ) : (
        <View style={styles.sheet}>{panel}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // zIndex keeps the chip bar + its open dropdown above the Routes panel (webPanelWrap),
  // which is a later absolute sibling and would otherwise paint on top and hide the dropdown.
  webTopBar: { position: 'absolute', top: 12, left: 16, right: 16, zIndex: 10 },
  webPanelWrap: { position: 'absolute', top: 68, left: 16, bottom: 16, width: 380 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '60%' },
  panel: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  title: { fontSize: 22, fontWeight: '800' },
  list: { flex: 1 },
  tapTip: {
    position: 'absolute',
    bottom: 16,
    alignSelf: 'center',
    maxWidth: 420,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
});
