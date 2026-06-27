// Public profile: read-only view of another rider's profile (avatar/initials,
// name, username, default vehicle). No edit controls — that lives in the
// signed-in user's own Profile tab.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getPublicProfile } from '@/lib/profiles';

export default function PublicProfileScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getPublicProfile(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Loading…</Text>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Profile not found.</Text>
      </Screen>
    );
  }

  return (
    <Screen center>
      <View style={styles.wrap}>
        <View style={styles.avatarWrap}>
          <Avatar url={profile.avatarUrl} name={profile.fullName || profile.username} size={96} />
        </View>

        <Text style={[styles.fullName, { color: colors.text }]}>
          {profile.fullName || 'Unnamed rider'}
        </Text>
        {profile.username && (
          <Text style={[styles.username, { color: colors.textSecondary }]}>@{profile.username}</Text>
        )}
        {profile.bio && (
          <Text style={[styles.bio, { color: colors.text }]}>{profile.bio}</Text>
        )}

        <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Default vehicle</Text>
          <Text style={[styles.value, { color: colors.text }]}>{profile.defaultVehicle}</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.two },
  avatarWrap: { marginBottom: Spacing.two },
  fullName: { fontSize: 22, fontWeight: '700' },
  username: { fontSize: 15 },
  bio: { fontSize: 14, textAlign: 'center', paddingHorizontal: Spacing.four },
  card: {
    width: '100%',
    borderRadius: 14,
    padding: Spacing.three,
    gap: Spacing.one,
    marginTop: Spacing.four,
  },
  label: { fontSize: 13 },
  value: { fontSize: 18, fontWeight: '600', textTransform: 'capitalize' },
});
