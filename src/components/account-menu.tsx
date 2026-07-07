// Top-right avatar button that opens an account dropdown (My Content / Settings /
// Log Out). Cross-platform: a transparent Modal with a top-right anchored panel.
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Elevation, Radii, Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getMyProfile } from '@/lib/profile';

type Item = { label: string; icon: keyof typeof Ionicons.glyphMap; href: string };

const MY_CONTENT: Item[] = [
  { label: 'Profile', icon: 'person-outline', href: '/profile' },
  { label: 'Saved routes', icon: 'bookmark-outline', href: '/saved-routes' },
  { label: 'Completed activities', icon: 'trophy-outline', href: '/completed-activities' },
  { label: 'Your stats', icon: 'stats-chart-outline', href: '/stats' },
  { label: 'Leaderboard', icon: 'podium-outline', href: '/leaderboard' },
  { label: 'Challenges', icon: 'ribbon-outline', href: '/challenges' },
  { label: 'Segments', icon: 'trending-up-outline', href: '/segments' },
];
const SETTINGS: Item[] = [
  { label: 'Account Settings', icon: 'settings-outline', href: '/settings' },
  { label: 'Help Guides', icon: 'help-circle-outline', href: '/help' },
  { label: 'Support', icon: 'chatbubble-ellipses-outline', href: '/support' },
  { label: "What's New", icon: 'sparkles-outline', href: '/whats-new' },
];

export function AccountMenuButton() {
  const colors = useTheme();
  const { session, signOut } = useAuth();
  const userId = session?.user?.id;
  const [open, setOpen] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ['my-profile', userId],
    queryFn: () => getMyProfile(userId as string),
    enabled: !!userId,
  });

  function go(href: string) {
    setOpen(false);
    router.push(href as never);
  }

  function renderItem(item: Item) {
    return (
      <Pressable
        key={item.href}
        accessibilityRole="button"
        onPress={() => go(item.href)}
        style={({ pressed }) => [styles.item, pressed && { opacity: StateOpacity.pressed }]}>
        <Ionicons name={item.icon} size={20} color={colors.textSecondary} />
        <Text style={[styles.itemLabel, { color: colors.text }]}>{item.label}</Text>
      </Pressable>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account menu"
        onPress={() => setOpen(true)}
        style={styles.trigger}>
        <Avatar url={profile?.avatarUrl} name={profile?.fullName || session?.user?.email} size={32} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            style={[styles.panel, { backgroundColor: colors.background, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}>
            <Text style={[styles.section, { color: colors.textSecondary }]}>My Content</Text>
            {MY_CONTENT.map(renderItem)}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[styles.section, { color: colors.textSecondary }]}>Settings</Text>
            {SETTINGS.map(renderItem)}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                void signOut();
              }}
              style={({ pressed }) => [styles.item, pressed && { opacity: StateOpacity.pressed }]}>
              <Ionicons name="log-out-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.itemLabel, { color: colors.text }]}>Log Out</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { paddingHorizontal: Spacing.three },
  backdrop: { flex: 1 },
  panel: {
    position: 'absolute',
    top: 52,
    right: 8,
    width: 250,
    borderRadius: Radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    gap: 2,
    ...Elevation.md,
  },
  section: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.one,
    paddingBottom: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: Radii.sm,
  },
  itemLabel: { fontSize: 15, fontWeight: '500' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one, marginHorizontal: Spacing.two },
});
