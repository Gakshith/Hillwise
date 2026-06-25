// Ride detail: shows the ride's info, attached route (if any), the going roster,
// and a state-aware join/leave action. Joining/leaving go through the race-safe
// join_ride/leave_ride RPCs; this screen just wires the mutation + invalidation.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Platform, Alert, StyleSheet, Text, View } from 'react-native';

import { JoinButton } from '@/components/join-button';
import { MemberAvatars } from '@/components/member-avatars';
import { RouteLegend } from '@/components/route-legend';
import { RouteMap } from '@/components/route-map';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { deriveRideState, formatStartAt, spotsLeft } from '@/lib/ride-state';
import { getRide, getRideMembers, joinRide, leaveRide, myMembership } from '@/lib/rides';
import type { MemberStatus } from '@/lib/ride-types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function RideDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();

  const { data: ride, isLoading } = useQuery({
    queryKey: ['ride', id],
    queryFn: () => getRide(id),
    enabled: !!id,
  });

  const { data: members } = useQuery({
    queryKey: ['ride', id, 'members'],
    queryFn: () => getRideMembers(id),
    enabled: !!id,
  });

  const { data: me } = useQuery({
    queryKey: ['ride', id, 'me'],
    queryFn: () => (session ? myMembership(id, session.user.id) : null),
    enabled: !!id,
  });

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['ride', id] });
    queryClient.invalidateQueries({ queryKey: ['ride', id, 'members'] });
    queryClient.invalidateQueries({ queryKey: ['ride', id, 'me'] });
    queryClient.invalidateQueries({ queryKey: ['rides', 'feed'] });
  }

  const joinMutation = useMutation({
    mutationFn: () => joinRide(id),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not join', (err as Error).message),
  });

  const leaveMutation = useMutation({
    mutationFn: () => leaveRide(id),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not leave', (err as Error).message),
  });

  function handleJoin() {
    if (!session) {
      notify('Sign in required', 'Sign in to join this ride.');
      return;
    }
    joinMutation.mutate();
  }

  function handleLeave() {
    leaveMutation.mutate();
  }

  if (isLoading) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Loading…</Text>
      </Screen>
    );
  }

  if (!ride) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>Ride not found.</Text>
      </Screen>
    );
  }

  const state = deriveRideState(ride, new Date());
  const cap = ride.capacity;
  const going = `${ride.goingCount}${cap !== null ? `/${cap}` : ''} going`;
  const mutating = joinMutation.isPending || leaveMutation.isPending;
  const host = members?.find((m) => m.role === 'host');
  const hostName = host?.profile?.fullName || host?.profile?.username || 'a rider';
  const isHost = !!session && ride.hostId === session.user.id;

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{ride.meetLabel}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>Hosted by {hostName}</Text>

      {ride.route && (
        <>
          <RouteMap coordinates={ride.route.coordinates} profile={ride.route.profile} height={220} />
          <RouteLegend />
        </>
      )}

      <Text style={[styles.meta, { color: colors.textSecondary }]}>{going}</Text>
      <MemberAvatars members={members ?? []} />

      {state === 'cancelled' && (
        <Text style={[styles.banner, { color: colors.textSecondary }]}>This ride was cancelled.</Text>
      )}
      {state === 'completed' && (
        <Text style={[styles.banner, { color: colors.textSecondary }]}>This ride has already happened.</Text>
      )}

      {state !== 'cancelled' && state !== 'completed' && (
        isHost ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            You’re hosting this ride.
          </Text>
        ) : (
          <JoinButton
            membership={me as MemberStatus | null}
            joinPolicy={ride.joinPolicy}
            isFull={spotsLeft(ride) === 0}
            onJoin={handleJoin}
            onLeave={handleLeave}
            loading={mutating}
          />
        )
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  meta: { fontSize: 14 },
  banner: { fontSize: 14, fontStyle: 'italic', marginVertical: Spacing.two },
});
