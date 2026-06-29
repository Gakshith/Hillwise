// Privacy Policy — static screen, also served on web for the app-store listing URL.
// Starter content tailored to Hillwise; review with legal counsel before launch.
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const EFFECTIVE = 'June 29, 2026';
const CONTACT = 'akashgojuru18@gmail.com';

const SECTIONS: { h: string; p: string }[] = [
  {
    h: 'Overview',
    p: 'Hillwise helps cyclists plan elevation-aware routes, ride together, and share activities. This policy explains what we collect, why, and the choices you have.',
  },
  {
    h: 'Information we collect',
    p: 'Account details you provide (email, name, username, bio, avatar, home area). Location data: with your permission, GPS while planning or recording a ride, used to draw routes, compute elevation and distance, and order nearby rides. Content you create: routes, group rides, messages, comments, photos, follows, and completed activities. Basic device and usage information needed to operate the app.',
  },
  {
    h: 'How we use it',
    p: 'To provide the core features — route planning, group rides, chat and direct messages, the activity feed, and your profile — and to keep the service secure and working. We do not sell your personal information.',
  },
  {
    h: 'Sharing',
    p: 'Content you choose to make public (public routes, profiles, group rides, and activities) is visible to other riders. We use service providers to run the app, including Supabase (database, authentication, and file storage) and Mapbox (maps and geocoding). They process data only to provide their service to us.',
  },
  {
    h: 'Location',
    p: 'Location access is optional and only used while you are actively planning, navigating, or recording a ride. You can revoke location permission at any time in your device settings; some features will be limited without it.',
  },
  {
    h: 'Your choices and rights',
    p: 'You can edit your profile at any time and delete your account permanently from Settings → Delete account, which removes your profile, routes, rides, messages, activities, and related content. You may also contact us to request access to or deletion of your data.',
  },
  {
    h: 'Data retention',
    p: 'We keep your information while your account is active. When you delete your account, your data is removed from our systems; backups are purged on a rolling basis.',
  },
  {
    h: 'Children',
    p: 'Hillwise is not directed to children under 13, and we do not knowingly collect information from them.',
  },
  {
    h: 'Changes',
    p: 'We may update this policy; material changes will be reflected here with a new effective date.',
  },
  {
    h: 'Contact',
    p: `Questions about privacy? Email ${CONTACT}.`,
  },
];

export default function Privacy() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Privacy Policy</Text>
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
