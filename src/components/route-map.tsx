// RouteMap: renders a route as a Mapbox static map image. Cross-platform (web,
// iOS, Android) with no native map SDK. Falls back to a placeholder when Mapbox
// isn't configured or there are no coordinates.

import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import { colorSegments } from '@/lib/route-gradient';
import { staticMapUrl } from '@/lib/static-map';
import type { ElevationSample, LngLat } from '@/lib/types';

export function RouteMap({
  coordinates,
  profile,
  height = 200,
}: {
  coordinates: LngLat[];
  profile?: ElevationSample[];
  height?: number;
}) {
  const colors = useTheme();

  if (!isMapboxConfigured || coordinates.length === 0) {
    return (
      <View
        style={[
          styles.placeholder,
          { height, backgroundColor: colors.backgroundElement },
        ]}>
        <Text style={{ color: colors.textSecondary }}>Map unavailable</Text>
      </View>
    );
  }

  const segments =
    profile && profile.length > 1 && coordinates.length > 1
      ? colorSegments(coordinates, profile)
      : undefined;

  const start = coordinates[0];
  const end = coordinates[coordinates.length - 1];
  const uri = staticMapUrl(coordinates, {
    token: MAPBOX_TOKEN,
    width: 640,
    height: Math.round(height * 2),
    segments,
    markers: [
      { lngLat: start, color: '16A34A' },
      { lngLat: end, color: 'DC2626' },
    ],
  });

  return (
    <Image
      source={{ uri }}
      style={[styles.map, { height }]}
      contentFit="cover"
      transition={200}
      accessibilityLabel="Route map"
    />
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', borderRadius: 14 },
  placeholder: {
    width: '100%',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
  },
});
