// Native/default Explore map: a static Mapbox image backdrop. The interactive
// pan/zoom/overlay map (explore-map.web.tsx) needs mapbox-gl, which is web-only
// until an EAS dev build adds @rnmapbox/maps. Same props on both platforms.
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import type { LngLat } from '@/lib/types';
import type { ExploreRoute } from '@/lib/explore';

export type ExploreMapProps = {
  center: LngLat;
  radiusMi: number;
  routes: ExploreRoute[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMapClick?: (p: LngLat) => void;
};

export function ExploreMap({ center }: ExploreMapProps) {
  if (!isMapboxConfigured) return <View style={[styles.fill, { backgroundColor: '#cfe3d6' }]} />;
  const uri =
    `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/` +
    `${center.lng},${center.lat},10,0/600x900?access_token=${MAPBOX_TOKEN}`;
  return (
    <View style={styles.fill}>
      <Image source={{ uri }} style={styles.fill} contentFit="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
