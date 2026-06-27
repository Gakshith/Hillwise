// Account Settings — edit profile, account info, appearance note, sign out.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

export default function Settings() {
  const colors = useTheme();
  const { session, signOut } = useAuth();

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Account Settings</Text>

      <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Signed in as</Text>
        <Text style={[styles.value, { color: colors.text }]}>{session?.user?.email ?? 'Unknown'}</Text>
      </View>

      <Button label="Edit profile" variant="secondary" onPress={() => router.push('/profile/edit')} />

      <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Appearance</Text>
        <Text style={[styles.value, { color: colors.text }]}>Follows your device theme</Text>
      </View>

      <Button label="Log out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  label: { fontSize: 13 },
  value: { fontSize: 16, fontWeight: '600' },
});
