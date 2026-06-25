// Public profile: read-only view of another rider's profile (avatar/initials,
// name, username, default vehicle). No edit controls — that lives in the
// signed-in user's own Profile tab.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getPublicProfile } from '@/lib/profiles';

function initialsFor(fullName: string | null, username: string | null): string {
  const source = fullName || username || '?';
  return source.trim().slice(0, 2).toUpperCase();
}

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
        <View style={[styles.avatar, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
          <Text style={[styles.initials, { color: colors.text }]}>
            {initialsFor(profile.fullName, profile.username)}
          </Text>
        </View>

        <Text style={[styles.fullName, { color: colors.text }]}>
          {profile.fullName || 'Unnamed rider'}
        </Text>
        {profile.username && (
          <Text style={[styles.username, { color: colors.textSecondary }]}>@{profile.username}</Text>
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
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  initials: { fontSize: 32, fontWeight: '700' },
  fullName: { fontSize: 22, fontWeight: '700' },
  username: { fontSize: 15 },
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
