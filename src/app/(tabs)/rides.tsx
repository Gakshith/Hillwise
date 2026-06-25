// Rides feed: discover upcoming public group rides.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/ride-card';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listRides } from '@/lib/rides';

export default function Rides() {
  const colors = useTheme();
  const { data: rides, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['rides', 'feed'],
    queryFn: () => listRides(),
  });

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>Group rides</Text>
        <Button label="Post a ride" onPress={() => router.push('/ride/create')} />
      </View>
      {isLoading ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading rides…</Text>
      ) : !rides || rides.length === 0 ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>
          No upcoming rides yet. Post the first one!
        </Text>
      ) : (
        <FlatList
          data={rides}
          keyExtractor={(r) => r.id}
          refreshing={isRefetching}
          onRefresh={refetch}
          contentContainerStyle={{ gap: Spacing.three }}
          renderItem={({ item }) => (
            <RideCard ride={item} onPress={() => router.push(`/ride/${item.id}`)} />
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
});
