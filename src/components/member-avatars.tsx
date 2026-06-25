// Roster of going members; each avatar links to that rider's public profile.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RideMember } from '@/lib/ride-types';

function initials(m: RideMember): string {
  const n = m.profile?.fullName || m.profile?.username || '?';
  return n.trim().slice(0, 2).toUpperCase();
}

export function MemberAvatars({ members }: { members: RideMember[] }) {
  const colors = useTheme();
  const going = members.filter((m) => m.status === 'going');
  return (
    <View style={styles.wrap}>
      {going.map((m) => (
        <Pressable
          key={m.id}
          onPress={() => router.push(`/user/${m.userId}`)}
          accessibilityLabel={`View ${m.profile?.fullName ?? 'rider'} profile`}
          style={[styles.avatar, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
          <Text style={[styles.initials, { color: colors.text }]}>{initials(m)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  avatar: {
    width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center', justifyContent: 'center',
  },
  initials: { fontSize: 14, fontWeight: '700' },
});
