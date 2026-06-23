// Home tab: a simple list of placeholder items. Tapping a row navigates to the
// detail route, demonstrating shared stack navigation across platforms.

import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PLACEHOLDER_ITEMS } from '@/lib/placeholder-data';

export default function Home() {
  const colors = useTheme();

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Home</Text>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        Placeholder feed — replace with real Hillwise content.
      </Text>

      <View style={styles.list}>
        {PLACEHOLDER_ITEMS.map((item) => (
          <Link key={item.id} href={`/detail/${item.id}`} asChild>
            <Pressable
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: colors.backgroundElement },
                pressed && { opacity: 0.7 },
              ]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {item.title}
              </Text>
              <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
                {item.subtitle}
              </Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  caption: { fontSize: 14 },
  list: { gap: Spacing.three },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  cardSubtitle: { fontSize: 14 },
});
