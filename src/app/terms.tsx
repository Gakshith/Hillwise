// Terms of Service — static screen, also served on web for the app-store listing URL.
// Starter content tailored to Hillwise; review with legal counsel before launch.
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const EFFECTIVE = 'June 29, 2026';
const CONTACT = 'akashgojuru18@gmail.com';

const SECTIONS: { h: string; p: string }[] = [
  {
    h: 'Acceptance',
    p: 'By creating an account or using Hillwise, you agree to these terms. If you do not agree, do not use the app.',
  },
  {
    h: 'Your account',
    p: 'You are responsible for your account and for keeping your login secure. Provide accurate information and you must be at least 13 years old to use Hillwise.',
  },
  {
    h: 'Acceptable use',
    p: 'Be respectful to other riders. Do not post unlawful, harassing, or infringing content, impersonate others, or misuse the service. We may remove content or suspend accounts that violate these terms.',
  },
  {
    h: 'Your content',
    p: 'You keep ownership of the routes, activities, messages, and photos you create. You grant Hillwise the license needed to host and display that content so the app can function, including showing public content to other riders.',
  },
  {
    h: 'Riding safety',
    p: 'Hillwise provides route and elevation information for planning only. Conditions change and data can be inaccurate. You are responsible for riding safely, obeying traffic laws, and assessing routes before and during a ride. Use Hillwise at your own risk.',
  },
  {
    h: 'Third-party services',
    p: 'Maps, geocoding, and backend services are provided by third parties (including Mapbox and Supabase) and are subject to their terms.',
  },
  {
    h: 'Disclaimers',
    p: 'The service is provided “as is” without warranties of any kind. To the extent permitted by law, Hillwise is not liable for indirect or incidental damages arising from your use of the app.',
  },
  {
    h: 'Termination',
    p: 'You may delete your account at any time from Settings → Delete account. We may suspend or terminate accounts that violate these terms.',
  },
  {
    h: 'Changes',
    p: 'We may update these terms; continued use after changes means you accept them. Material changes will be reflected here with a new effective date.',
  },
  {
    h: 'Contact',
    p: `Questions about these terms? Email ${CONTACT}.`,
  },
];

export default function Terms() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Terms of Service</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>Effective {EFFECTIVE}</Text>
      <View style={styles.list}>
        {SECTIONS.map((s) => (
          <View key={s.h} style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
            <Text style={[styles.h, { color: colors.text }]}>{s.h}</Text>
            <Text style={[styles.p, { color: colors.textSecondary }]}>{s.p}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  meta: { fontSize: 13, marginTop: Spacing.one, marginBottom: Spacing.two },
  list: { gap: Spacing.two },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  h: { fontSize: 16, fontWeight: '600' },
  p: { fontSize: 14, lineHeight: 20 },
});
