// Ride detail: shows the ride's info, attached route (if any), the going roster,
// and a state-aware join/leave action. Joining/leaving go through the race-safe
// join_ride/leave_ride RPCs; this screen just wires the mutation + invalidation.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, Alert, StyleSheet, Text, View } from 'react-native';

import { JoinButton } from '@/components/join-button';
import { MemberAvatars } from '@/components/member-avatars';
import { RideActions } from '@/components/ride-actions';
import { RouteLegend } from '@/components/route-legend';
import { RouteMap } from '@/components/route-map';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getGroupThread, getOrCreateDm } from '@/lib/messages';
import { deriveRideState, formatStartAt, formatTimeRange, spotsLeft } from '@/lib/ride-state';
import {
  approveMember,
  cancelRide,
  declineMember,
  getRide,
  getRideMembers,
  joinRide,
  leaveRide,
  myMembership,
  removeMember,
} from '@/lib/rides';
import type { MemberStatus, RideMember } from '@/lib/ride-types';

function memberName(member: RideMember): string {
  return member.profile?.fullName || member.profile?.username || 'A rider';
}

function confirm(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: 'destructive', onPress: onConfirm },
  ]);
}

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

  const approveMutation = useMutation({
    mutationFn: (userId: string) => approveMember(id, userId),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not approve', (err as Error).message),
  });

  const declineMutation = useMutation({
    mutationFn: (userId: string) => declineMember(id, userId),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not decline', (err as Error).message),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeMember(id, userId),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not remove', (err as Error).message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelRide(id),
    onSuccess: invalidateAll,
    onError: (err) => notify('Could not cancel ride', (err as Error).message),
  });

  const groupThreadMutation = useMutation({
    mutationFn: () => getGroupThread(id),
    onSuccess: (thread) => {
      if (thread) {
        router.push(`/chat/${thread.id}`);
      } else {
        notify('Chat unavailable', 'This ride does not have a group chat yet.');
      }
    },
    onError: (err) => notify('Could not open chat', (err as Error).message),
  });

  const dmThreadMutation = useMutation({
    mutationFn: () => getOrCreateDm(id, ride!.hostId),
    onSuccess: (threadId) => router.push(`/chat/${threadId}`),
    onError: (err) => notify('Could not message host', (err as Error).message),
  });

  function handleCancelRide() {
    confirm('Cancel ride', 'Are you sure you want to cancel this ride? This cannot be undone.', () =>
      cancelMutation.mutate()
    );
  }

  function handleRemoveMember(userId: string, name: string) {
    confirm('Remove rider', `Remove ${name} from this ride?`, () => removeMutation.mutate(userId));
  }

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
  const pendingMembers = members?.filter((m) => m.status === 'pending') ?? [];
  const activeMembers =
    members?.filter((m) => m.role !== 'host' && (m.status === 'going' || m.status === 'waitlisted')) ?? [];

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
      {ride.endAt && (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {formatTimeRange(ride.startAt, ride.endAt)}
        </Text>
      )}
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

      <RideActions rideId={ride.id} title={ride.title} />

      {/* Go Live — shown when the ride has started and the user is host or going. */}
      {state === 'completed' && (isHost || me === 'going') && (
        <Button
          label="🟢 Go Live"
          onPress={() => router.push(`/ride/${id}/live`)}
          style={styles.goLiveButton}
        />
      )}

      <View style={styles.chatActions}>
        {(isHost || me === 'going') && (
          <Button
            label="Chat"
            variant="secondary"
            onPress={() => groupThreadMutation.mutate()}
            loading={groupThreadMutation.isPending}
            style={styles.chatButton}
          />
        )}
        {!isHost && !!session && (
          <Button
            label="Message host"
            variant="secondary"
            onPress={() => dmThreadMutation.mutate()}
            loading={dmThreadMutation.isPending}
            style={styles.chatButton}
          />
        )}
      </View>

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

      {isHost && (
        <View style={styles.hostSection}>
          {pendingMembers.length > 0 && (
            <View style={styles.hostBlock}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Requests</Text>
              {pendingMembers.map((member) => (
                <View key={member.id} style={styles.memberRow}>
                  <Text style={[styles.meta, { color: colors.text }]}>{memberName(member)}</Text>
                  <View style={styles.memberActions}>
                    <Button
                      label="Approve"
                      onPress={() => approveMutation.mutate(member.userId)}
                      loading={approveMutation.isPending}
                      style={styles.actionButton}
                    />
                    <Button
                      label="Decline"
                      variant="secondary"
                      onPress={() => declineMutation.mutate(member.userId)}
                      loading={declineMutation.isPending}
                      style={styles.actionButton}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}

          {activeMembers.length > 0 && (
            <View style={styles.hostBlock}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Members</Text>
              {activeMembers.map((member) => (
                <View key={member.id} style={styles.memberRow}>
                  <Text style={[styles.meta, { color: colors.text }]}>{memberName(member)}</Text>
                  <Button
                    label="Remove"
                    variant="secondary"
                    onPress={() => handleRemoveMember(member.userId, memberName(member))}
                    loading={removeMutation.isPending}
                    style={styles.actionButton}
                  />
                </View>
              ))}
            </View>
          )}

          {state !== 'cancelled' && state !== 'completed' && (
            <Button
              label="Cancel ride"
              variant="secondary"
              onPress={handleCancelRide}
              loading={cancelMutation.isPending}
              style={styles.cancelButton}
            />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  meta: { fontSize: 14 },
  banner: { fontSize: 14, fontStyle: 'italic', marginVertical: Spacing.two },
  chatActions: { flexDirection: 'row', gap: Spacing.two, marginVertical: Spacing.two },
  chatButton: { flex: 1 },
  hostSection: { marginTop: Spacing.four },
  hostBlock: { marginBottom: Spacing.four },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginBottom: Spacing.two },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
  memberActions: { flexDirection: 'row', gap: Spacing.two },
  actionButton: { height: 36, paddingHorizontal: Spacing.two },
  cancelButton: { marginTop: Spacing.two },
  goLiveButton: { marginVertical: Spacing.two },
});
