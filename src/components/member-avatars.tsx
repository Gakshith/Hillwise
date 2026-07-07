// Roster of going members; each avatar links to that rider's public profile.
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Radii, Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RideMember } from '@/lib/ride-types';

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
          style={({ pressed }: any) => [
            styles.avatar,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
            pressed && { opacity: StateOpacity.pressed },
          ]}>
          <Avatar url={m.profile?.avatarUrl} name={m.profile?.fullName || m.profile?.username} size={40} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  avatar: {
    width: 40, height: 40, borderRadius: Radii.pill, borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center', justifyContent: 'center',
  },
});
