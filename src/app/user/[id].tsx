// Public profile: read-only view of another rider's profile (avatar/initials,
// name, username, default vehicle). No edit controls — that lives in the
// signed-in user's own Profile tab.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform, Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { followUser, getFollowStats, unfollowUser } from '@/lib/follows';
import { getOrCreateDm } from '@/lib/messages';
import { getPublicProfile } from '@/lib/profiles';

export default function PublicProfileScreen() {
  const colors = useTheme();
  const { session } = useAuth();
  const myId = session?.user?.id;
  const queryClient = useQueryClient();
  const { id, rideId } = useLocalSearchParams<{ id: string; rideId?: string }>();
  const isSelf = myId === id;

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getPublicProfile(id),
    enabled: !!id,
  });

  const { data: follow } = useQuery({
    queryKey: ['follow-stats', id],
    queryFn: () => getFollowStats(id),
    enabled: !!id,
  });

  const followMutation = useMutation({
    mutationFn: () =>
      follow?.isFollowing ? unfollowUser(myId as string, id) : followUser(myId as string, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['follow-stats', id] }),
  });

  const dmMutation = useMutation({
    mutationFn: () => getOrCreateDm(rideId as string, id),
    onSuccess: (threadId) => router.push(`/chat/${threadId}`),
    onError: (err) => {
      const msg = `Could not start chat\n\n${(err as Error).message}`;
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Could not start chat', (err as Error).message);
    },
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

        <View style={styles.counts}>
          <Text style={[styles.count, { color: colors.text }]}>
            {follow?.followers ?? 0} <Text style={{ color: colors.textSecondary }}>followers</Text>
          </Text>
          <Text style={[styles.count, { color: colors.text }]}>
            {follow?.following ?? 0} <Text style={{ color: colors.textSecondary }}>following</Text>
          </Text>
        </View>

        {!isSelf && (
          <View style={styles.actions}>
            <Button
              label={follow?.isFollowing ? 'Following' : 'Follow'}
              variant={follow?.isFollowing ? 'secondary' : 'primary'}
              onPress={() => myId && followMutation.mutate()}
              loading={followMutation.isPending}
            />
            {rideId && (
              <Button
                label="Message"
                variant="secondary"
                onPress={() => dmMutation.mutate()}
                loading={dmMutation.isPending}
              />
            )}
          </View>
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
  counts: { flexDirection: 'row', gap: Spacing.four, marginTop: Spacing.one },
  count: { fontSize: 15, fontWeight: '700' },
  actions: { width: '100%', gap: Spacing.two, marginTop: Spacing.two },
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
