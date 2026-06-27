// Rides feed: discover upcoming public group rides, or view your own.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/ride-card';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/hooks/use-theme';
import { nearbyRides } from '@/lib/geo-distance';
import { getCurrentLocation } from '@/lib/location';
import { listMyRides, listRides } from '@/lib/rides';
import type { Ride } from '@/lib/ride-types';

type Segment = 'discover' | 'mine';

export default function Rides() {
  const colors = useTheme();
  const { session } = useAuth();
  const [selected, setSelected] = useState<Segment>('discover');

  const { data: feedRides, isLoading: feedLoading, refetch: refetchFeed, isRefetching: feedRefetching } = useQuery({
    queryKey: ['rides', 'feed'],
    queryFn: () => listRides(),
  });

  const {
    data: myRides,
    isLoading: mineLoading,
    refetch: refetchMine,
    isRefetching: mineRefetching,
  } = useQuery({
    queryKey: ['rides', 'mine', session?.user.id],
    queryFn: () => (session ? listMyRides(session.user.id) : []),
    enabled: selected === 'mine' && !!session,
  });

  // User location (once) so Discover can order rides nearest-first.
  const { data: origin } = useQuery({
    queryKey: ['my-location'],
    queryFn: getCurrentLocation,
    staleTime: Infinity,
  });

  const isDiscover = selected === 'discover';
  const rides = isDiscover ? feedRides : myRides;
  const items: { ride: Ride; distanceM?: number }[] =
    isDiscover && origin && rides
      ? nearbyRides(rides, origin)
      : (rides ?? []).map((ride) => ({ ride }));
  const isLoading = isDiscover ? feedLoading : mineLoading;
  const isRefetching = isDiscover ? feedRefetching : mineRefetching;
  const refetch = isDiscover ? refetchFeed : refetchMine;

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>Group rides</Text>
        <View style={styles.segmented}>
          <Pressable
            onPress={() => setSelected('discover')}
            style={[
              styles.pill,
              {
                backgroundColor: isDiscover ? colors.accent : colors.backgroundElement,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.pillLabel, { color: isDiscover ? colors.background : colors.text }]}>
              Discover
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSelected('mine')}
            style={[
              styles.pill,
              {
                backgroundColor: !isDiscover ? colors.accent : colors.backgroundElement,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[styles.pillLabel, { color: !isDiscover ? colors.background : colors.text }]}>
              My rides
            </Text>
          </Pressable>
        </View>
        <Button label="Post a ride" onPress={() => router.push('/ride/create')} />
      </View>
      {!isDiscover && !session ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>Sign in to see your rides.</Text>
      ) : isLoading ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading rides…</Text>
      ) : !rides || rides.length === 0 ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>
          {isDiscover
            ? 'No upcoming rides yet. Post the first one!'
            : "You haven't joined or hosted any rides yet."}
        </Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.ride.id}
          refreshing={isRefetching}
          onRefresh={refetch}
          contentContainerStyle={{ gap: Spacing.three }}
          renderItem={({ item }) => (
            <RideCard
              ride={item.ride}
              distanceM={item.distanceM}
              onPress={() => router.push(`/ride/${item.ride.id}`)}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.two, marginBottom: Spacing.three },
  heading: { fontSize: 28, fontWeight: '700' },
  muted: { fontSize: 14 },
  segmented: { flexDirection: 'row', gap: Spacing.two },
  pill: { flex: 1, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 8, alignItems: 'center' },
  pillLabel: { fontSize: 14, fontWeight: '600' },
});
