// Native/default planner map: a static Mapbox image backdrop. Interactive A/B pins +
// route overlays (planner-map.web.tsx) need mapbox-gl, web-only until an EAS dev build.
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import type { EffortBucket, LngLat } from '@/lib/types';

export type PlannerMapProps = {
  a: LngLat | null;
  b: LngLat | null;
  routes: { id: string; coordinates: LngLat[]; bucket: EffortBucket }[];
  selectedId: string | null;
  basemap: 'outdoors' | 'satellite' | 'usgs';
  terrain: boolean;
  onMapClick: (p: LngLat) => void;
  onSelect: (id: string | null) => void;
  onCycleBasemap: () => void;
  onToggleTerrain: () => void;
};

export function PlannerMap({ a, b }: PlannerMapProps) {
  const c = a ?? b ?? { lng: -122.4194, lat: 37.7749 };
  if (!isMapboxConfigured) return <View style={[styles.fill, { backgroundColor: '#cfe3d6' }]} />;
  const uri =
    `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/` +
    `${c.lng},${c.lat},11,0/600x900?access_token=${MAPBOX_TOKEN}`;
  return (
    <View style={styles.fill}>
      <Image source={{ uri }} style={styles.fill} contentFit="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
