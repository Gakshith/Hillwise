// "Collections nearby" — a horizontal carousel of curated collection cards. Web adds
// prev/next arrow buttons; mobile just scrolls.
import { useRef } from 'react';
import { Image } from 'expo-image';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/use-theme';
import type { Collection } from '@/lib/explore';

const CARD_W = 240;

export function CollectionsCarousel({ items }: { items: Collection[] }) {
  const colors = useTheme();
  const ref = useRef<ScrollView | null>(null);
  const offset = useRef(0);

  if (items.length === 0) return null;

  const scrollBy = (dir: number) => {
    offset.current = Math.max(0, offset.current + dir * (CARD_W + 12));
    ref.current?.scrollTo({ x: offset.current, animated: true });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>Collections nearby</Text>
        {Platform.OS === 'web' && (
          <View style={styles.arrows}>
            <Pressable onPress={() => scrollBy(-1)} style={[styles.arrow, { borderColor: colors.border }]}>
              <Ionicons name="arrow-back" size={16} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => scrollBy(1)} style={[styles.arrow, { borderColor: colors.border }]}>
              <Ionicons name="arrow-forward" size={16} color={colors.text} />
            </Pressable>
          </View>
        )}
      </View>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {items.map((c) => (
          <View key={c.id} style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
            <Image source={c.coverUrl ? { uri: c.coverUrl } : undefined} style={styles.cover} contentFit="cover" />
            <View style={styles.overlay}>
              <Text numberOfLines={2} style={styles.cardTitle}>
                {c.title}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  arrows: { flexDirection: 'row', gap: 8 },
  arrow: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: CARD_W, height: 120, borderRadius: 12, overflow: 'hidden' },
  cover: { width: '100%', height: '100%' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, backgroundColor: 'rgba(0,0,0,0.35)' },
  cardTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
