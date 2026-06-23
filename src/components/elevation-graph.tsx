// ElevationGraph: a small SVG chart that renders a route's elevation profile
// as a filled area with a stroked line on top.

import { StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buildElevationPath } from '@/lib/elevation-graph';
import type { ElevationSample } from '@/lib/types';

const ACCENT = '#208AEF';
const VIEW_BOX_WIDTH = 300;

type ElevationGraphProps = {
  samples: ElevationSample[];
  height?: number;
};

export function ElevationGraph({ samples, height = 160 }: ElevationGraphProps) {
  const theme = useTheme();

  if (samples.length === 0) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: theme.backgroundElement, height },
        ]}>
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
          No elevation data
        </Text>
      </View>
    );
  }

  const { line, area } = buildElevationPath(samples, VIEW_BOX_WIDTH, height);

  return (
    <View
      style={[styles.container, { backgroundColor: theme.backgroundElement }]}>
      <Svg width="100%" viewBox={`0 0 ${VIEW_BOX_WIDTH} ${height}`}>
        <Path d={area} fill={ACCENT} fillOpacity={0.15} />
        <Path d={line} stroke={ACCENT} strokeWidth={2} fill="none" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    padding: Spacing.three,
    justifyContent: 'center',
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 14,
  },
});
