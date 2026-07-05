// 9:16 story share card. Dumb view of ShareCardModel; rendered offscreen and
// snapshotted by share-image.ts. Fixed 360x640 layout, captured at 3x = 1080x1920.
import React, { forwardRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { ShareCardModel } from '@/lib/share-card-core';

const ORANGE = '#EA580C';
const BG = '#0B0F0C';

export const ShareCard = forwardRef<View, { model: ShareCardModel }>(function ShareCard(
  { model },
  ref,
) {
  const [mapFailed, setMapFailed] = useState(false);
  const showMap = model.mapUrl !== null && !mapFailed;
  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      {showMap ? (
        <Image
          source={{ uri: model.mapUrl! }}
          style={styles.map}
          resizeMode="cover"
          onError={() => setMapFailed(true)}
        />
      ) : (
        <View style={[styles.map, styles.gradientFallback]} />
      )}
      <View style={styles.footer}>
        <Text style={styles.title} numberOfLines={2}>{model.title}</Text>
        <Text style={styles.sub}>{model.riderName} · {model.dateLine}</Text>
        <View style={styles.statRow}>
          {model.stats.map((s) => (
            <View key={s.label} style={styles.stat}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.brand}>HILLWISE</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: 360, height: 640, backgroundColor: BG },
  map: { width: 360, height: 426 },
  gradientFallback: { backgroundColor: '#17301F' }, // ponytail: flat brand green; real gradient needs expo-linear-gradient
  footer: { flex: 1, paddingHorizontal: 20, paddingTop: 18, justifyContent: 'space-between', paddingBottom: 16 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: '#9CA39D', fontSize: 14, marginTop: 2 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  stat: { alignItems: 'flex-start' },
  statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  statLabel: { color: '#9CA39D', fontSize: 11, marginTop: 2 },
  brand: { color: ORANGE, fontSize: 16, fontWeight: '900', letterSpacing: 4, marginTop: 12 },
});
