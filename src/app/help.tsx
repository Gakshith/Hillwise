// Help Guides — short how-to topics for Hillwise.
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TOPICS: { q: string; a: string }[] = [
  {
    q: 'Plan a ride',
    a: 'On the Plan tab, enter a start and destination, pick your vehicle, and tap Find routes. Routes are ranked easiest-first by hilliness, with an elevation graph and effort score.',
  },
  {
    q: 'Save a route',
    a: 'After planning, tap “Save route”. Find saved routes under your account menu or the Profile tab.',
  },
  {
    q: 'Group rides',
    a: 'On the Rides tab, post a ride or join one. Each ride has a group chat; open it from the ride and say hi.',
  },
  {
    q: 'Message another rider',
    a: 'Open a ride’s chat, tap someone’s name or photo to view their profile, then tap Message. Your conversations live in the Messages tab.',
  },
  {
    q: 'Use my location',
    a: 'Tap “Use my location” on a place field to fill it from GPS. Allow location access when prompted.',
  },
];

export default function Help() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Help Guides</Text>
      <View style={styles.list}>
        {TOPICS.map((t) => (
          <View key={t.q} style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
            <Text style={[styles.q, { color: colors.text }]}>{t.q}</Text>
            <Text style={[styles.a, { color: colors.textSecondary }]}>{t.a}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  list: { gap: Spacing.two },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  q: { fontSize: 16, fontWeight: '600' },
  a: { fontSize: 14, lineHeight: 20 },
});
