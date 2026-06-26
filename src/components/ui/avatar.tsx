// Avatar: a photo (via expo-image) when a URL is set, else a colored initials circle.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export function initialsOf(name: string | null | undefined): string {
  const n = (name || '').trim();
  return n ? n.slice(0, 2).toUpperCase() : '?';
}

export function Avatar({
  url,
  name,
  size = 40,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
}) {
  const colors = useTheme();
  const radius = size / 2;

  if (url) {
    return (
      <Image
        source={{ uri: url }}
        style={{ width: size, height: size, borderRadius: radius }}
        contentFit="cover"
        accessibilityLabel={name ? `${name} avatar` : 'Avatar'}
      />
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius, backgroundColor: colors.accent },
      ]}>
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.4) }]}>{initialsOf(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#ffffff', fontWeight: '700' },
});
