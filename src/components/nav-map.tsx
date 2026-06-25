// Native fallback for the follow-mode map. The interactive following map uses
// @rnmapbox/maps, which needs an EAS dev build; until then native shows the static
// route map. The Navigate screen's live stats still work from GPS.

import { StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ElevationSample, LngLat } from '@/lib/types';

type NavMapProps = {
  coordinates: LngLat[];
  position: LngLat | null;
  followKey?: number;
  profile?: ElevationSample[];
  distanceM?: number;
};

export function NavMap({ coordinates, profile }: NavMapProps) {
  const colors = useTheme();
  return (
    <View style={styles.fill}>
      <RouteMap coordinates={coordinates} profile={profile} height={420} />
      <View style={styles.note}>
        <Text style={[styles.noteText, { color: colors.textSecondary }]}>
          Live following map available in the installed app.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center' },
  note: { padding: Spacing.three, alignItems: 'center' },
  noteText: { fontSize: 13, fontStyle: 'italic' },
});
