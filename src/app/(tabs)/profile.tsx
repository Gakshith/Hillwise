// Profile tab: shows the signed-in user and a sign-out action. Signing out clears
// the session, and the root guard returns the user to the auth flow.

import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

export default function Profile() {
  const colors = useTheme();
  const { session, signOut } = useAuth();
  const email = session?.user?.email ?? 'Unknown';

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Profile</Text>

      <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Signed in as
        </Text>
        <Text style={[styles.value, { color: colors.text }]}>{email}</Text>
      </View>

      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  label: { fontSize: 13 },
  value: { fontSize: 18, fontWeight: '600' },
});
