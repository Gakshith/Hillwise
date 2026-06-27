// What's New — recent Hillwise updates.
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const UPDATES: { date: string; items: string[] }[] = [
  {
    date: 'June 2026',
    items: [
      'Direct messages — message any rider you share a ride with, all in a new Messages tab.',
      'Group chats got a refresh: avatars, day dividers, timestamps, and photo sharing.',
      'Sign in with Google.',
      'Route maps now show start and end pins.',
      'Profiles with photo, bio, and an account menu.',
    ],
  },
];

export default function WhatsNew() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>What’s New</Text>
      <View style={styles.list}>
        {UPDATES.map((u) => (
          <View key={u.date} style={styles.group}>
            <Text style={[styles.date, { color: colors.textSecondary }]}>{u.date}</Text>
            {u.items.map((it, i) => (
              <View key={i} style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
                <Text style={[styles.item, { color: colors.text }]}>{it}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  list: { gap: Spacing.three },
  group: { gap: Spacing.two },
  date: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { borderRadius: 12, padding: Spacing.three },
  item: { fontSize: 14, lineHeight: 20 },
});
