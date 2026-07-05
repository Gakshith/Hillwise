// Public invite teaser: renders a ride summary without auth. CTA depends on
// session: signed-out -> sign-in; signed-in -> open the real ride screen.
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getInviteRide } from '@/lib/invites';
import { formatStartAt } from '@/lib/ride-state';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function JoinRide() {
  const colors = useTheme();
  const { rideId } = useLocalSearchParams<{ rideId: string }>();
  const { session } = useAuth();

  const { data: ride, isLoading } = useQuery({
    queryKey: ['invite', rideId],
    queryFn: () => getInviteRide(rideId),
    enabled: !!rideId,
  });

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!ride) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.brand, { color: colors.accent }]}>HILLWISE</Text>
        <Text style={[styles.title, { color: colors.text }]}>Ride unavailable</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          This ride may have been removed, or the link is wrong.
        </Text>
      </View>
    );
  }

  const spots =
    ride.capacity === null ? null : Math.max(0, ride.capacity - ride.goingCount);

  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <Text style={[styles.brand, { color: colors.accent }]}>HILLWISE</Text>
      <Text style={[styles.invite, { color: colors.textSecondary }]}>
        You&apos;re invited to a group ride
      </Text>
      <View style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{ride.title}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>Meet: {ride.meetLabel}</Text>
        <View style={styles.hostRow}>
          <Avatar url={ride.hostAvatar} name={ride.hostName} size={28} />
          <Text style={[styles.sub, { color: colors.textSecondary }]}>Hosted by {ride.hostName}</Text>
        </View>
        {ride.distanceM !== null && (
          <Text style={[styles.stats, { color: colors.text }]}>
            {metersToMiles(ride.distanceM).toFixed(1)} mi
            {ride.ascentM !== null ? ` · ↗ ${Math.round(metersToFeet(ride.ascentM))} ft` : ''}
          </Text>
        )}
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          {ride.goingCount} going{spots !== null ? ` · ${spots} spots left` : ''}
        </Text>
        {ride.status !== 'open' && (
          <Text style={[styles.sub, { color: colors.accent }]}>
            This ride is {ride.status}.
          </Text>
        )}
      </View>
      {session ? (
        <Button label="Open ride" onPress={() => router.replace(`/ride/${rideId}`)} />
      ) : (
        <Button label="Sign in to join" onPress={() => router.replace('/')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.two },
  brand: { fontSize: 18, fontWeight: '900', letterSpacing: 4 },
  invite: { fontSize: 14, marginBottom: Spacing.two },
  card: { width: '100%', maxWidth: 420, borderWidth: 1, borderRadius: 16, padding: Spacing.four, gap: 6, marginBottom: Spacing.three },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 14 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  stats: { fontSize: 16, fontWeight: '700', marginTop: 4 },
});
