// Detail screen: reads the `id` route param and renders the matching item.
// Demonstrates dynamic routing shared across native and web.

import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getItem } from '@/lib/placeholder-data';

export default function Detail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = getItem(id);

  return (
    <Screen>
      <Stack.Screen options={{ title: item?.title ?? 'Detail' }} />

      {item ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {item.subtitle}
          </Text>
          <Text style={[styles.body, { color: colors.text }]}>{item.body}</Text>
        </>
      ) : (
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Item “{id}” was not found.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '700' },
  subtitle: { fontSize: 16 },
  body: { fontSize: 16, lineHeight: 24, marginTop: Spacing.two },
});
