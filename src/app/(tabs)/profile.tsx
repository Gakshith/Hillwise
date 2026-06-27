// Profile tab: the signed-in user's photo/name/bio, saved routes, and sign-out.

import { useQuery } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getMyProfile } from '@/lib/profile';
import { bucketColor } from '@/lib/route-summary';
import { listSavedRoutes } from '@/lib/routes';
import { savedRouteSummary } from '@/lib/saved-route-view';

export default function Profile() {
  const colors = useTheme();
  const { session, signOut } = useAuth();
  const userId = session?.user?.id;
  const email = session?.user?.email ?? 'Unknown';

  const { data: profile } = useQuery({
    queryKey: ['my-profile', userId],
    queryFn: () => getMyProfile(userId as string),
    enabled: !!userId,
  });

  const { data: routes, isLoading } = useQuery({
    queryKey: ['saved-routes', userId],
    queryFn: () => listSavedRoutes(userId as string),
    enabled: !!userId,
  });

  const displayName = profile?.fullName || email;

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit profile photo"
          onPress={() => router.push('/profile/edit')}
          style={styles.avatarWrap}>
          <Avatar url={profile?.avatarUrl} name={displayName} size={88} />
          <View style={[styles.cameraBadge, { backgroundColor: colors.accent, borderColor: colors.background }]}>
            <Text style={styles.cameraBadgeIcon}>📷</Text>
          </View>
        </Pressable>

        <Text style={[styles.fullName, { color: colors.text }]}>{displayName}</Text>
        {profile?.username && (
          <Text style={[styles.username, { color: colors.textSecondary }]}>@{profile.username}</Text>
        )}
        {profile?.bio && (
          <Text style={[styles.bio, { color: colors.text }]}>{profile.bio}</Text>
        )}

        {profile?.defaultVehicle && (
          <View style={[styles.vehicleChip, { backgroundColor: colors.backgroundElement }]}>
            <Text style={[styles.vehicleChipText, { color: colors.text }]}>{profile.defaultVehicle}</Text>
          </View>
        )}

        <Button label="Edit profile" variant="secondary" onPress={() => router.push('/profile/edit')} />
      </View>

      <Text style={[styles.section, { color: colors.text }]}>Saved routes</Text>

      {isLoading && (
        <Text style={{ color: colors.textSecondary }}>Loading…</Text>
      )}

      {!isLoading && (!routes || routes.length === 0) && (
        <Text style={{ color: colors.textSecondary }}>
          No saved routes yet. Plan a ride and tap “Save route”.
        </Text>
      )}

      <View style={styles.list}>
        {routes?.map((row) => {
          const s = savedRouteSummary(row);
          return (
            <Link key={row.id} href={{ pathname: '/route/[id]', params: { id: row.id } }} asChild>
              <Pressable
                style={({ pressed }) => [
                  styles.routeCard,
                  { backgroundColor: colors.backgroundElement },
                  pressed && { opacity: 0.7 },
                ]}>
                <Text style={[styles.routeTitle, { color: colors.text }]}>{s.title}</Text>
                <View style={styles.routeMeta}>
                  <View style={[styles.pill, { backgroundColor: bucketColor(s.bucket) }]}>
                    <Text style={styles.pillText}>{s.bucket}</Text>
                  </View>
                  <Text style={{ color: colors.textSecondary }}>{s.stat}</Text>
                </View>
              </Pressable>
            </Link>
          );
        })}
      </View>

      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: Spacing.two, marginBottom: Spacing.two },
  avatarWrap: { position: 'relative' },
  cameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadgeIcon: { fontSize: 13 },
  fullName: { fontSize: 22, fontWeight: '700', marginTop: Spacing.one },
  username: { fontSize: 15 },
  bio: { fontSize: 14, textAlign: 'center', paddingHorizontal: Spacing.four },
  vehicleChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: 999,
    marginTop: Spacing.one,
  },
  vehicleChipText: { fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  section: { fontSize: 20, fontWeight: '600', marginTop: Spacing.two },
  list: { gap: Spacing.two },
  routeCard: { borderRadius: 14, padding: Spacing.three, gap: Spacing.two },
  routeTitle: { fontSize: 15, fontWeight: '600' },
  routeMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pill: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
