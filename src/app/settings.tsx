// Account Settings — edit profile, account info, notifications, legal, delete, sign out.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { DEFAULT_PREFS, getNotifyPrefs, type NotifyPrefs, setNotifyPref } from '@/lib/notify-prefs';

const NOTIFY_ROWS: { key: keyof NotifyPrefs; label: string }[] = [
  { key: 'notify_rides', label: 'Ride updates' },
  { key: 'notify_messages', label: 'Messages' },
  { key: 'notify_social', label: 'Follows & comments' },
];

// Cross-platform confirm dialog (RN Alert is a no-op on web).
function confirmDestructive(title: string, message: string, confirmLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

export default function Settings() {
  const colors = useTheme();
  const { session, signOut, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const { data: prefs = DEFAULT_PREFS } = useQuery({
    queryKey: ['notify-prefs', userId],
    queryFn: () => getNotifyPrefs(userId as string),
    enabled: !!userId,
  });

  const togglePref = useMutation({
    mutationFn: ({ key, value }: { key: keyof NotifyPrefs; value: boolean }) =>
      setNotifyPref(userId as string, key, value),
    onMutate: ({ key, value }) => {
      queryClient.setQueryData(['notify-prefs', userId], { ...prefs, [key]: value });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notify-prefs', userId] }),
  });

  async function handleDelete() {
    const ok = await confirmDestructive(
      'Delete account',
      'This permanently deletes your account and all your routes, rides, messages, and activities. This cannot be undone.',
      'Delete',
    );
    if (!ok) return;
    setDeleting(true);
    const { error } = await deleteAccount();
    setDeleting(false);
    if (error) {
      const msg = `Could not delete your account: ${error}`;
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Delete failed', msg);
    }
    // On success the auth listener clears the session and the root layout swaps to auth.
  }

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

      <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Notifications</Text>
        {NOTIFY_ROWS.map((row) => (
          <View key={row.key} style={styles.notifyRow}>
            <Text style={[styles.value, { color: colors.text }]}>{row.label}</Text>
            <Switch
              value={prefs[row.key]}
              onValueChange={(value) => togglePref.mutate({ key: row.key, value })}
              trackColor={{ true: colors.accent }}
            />
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Legal</Text>
        <Pressable onPress={() => router.push('/privacy')}>
          <Text style={[styles.link, { color: colors.accent }]}>Privacy Policy</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/terms')}>
          <Text style={[styles.link, { color: colors.accent }]}>Terms of Service</Text>
        </Pressable>
      </View>

      <Button label="Log out" variant="secondary" onPress={signOut} />

      <Pressable
        accessibilityRole="button"
        disabled={deleting}
        onPress={handleDelete}
        style={({ pressed }) => [styles.delete, pressed && { opacity: 0.6 }, deleting && { opacity: 0.5 }]}>
        <Text style={[styles.deleteLabel, { color: colors.danger }]}>
          {deleting ? 'Deleting…' : 'Delete account'}
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  label: { fontSize: 13 },
  value: { fontSize: 16, fontWeight: '600' },
  link: { fontSize: 16, fontWeight: '600', paddingVertical: 2 },
  notifyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  delete: { height: 50, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 16, fontWeight: '600' },
});
