// Plan screen: enter origin + destination, pick a vehicle, and get routes ranked
// by hilliness with an expandable elevation graph. Falls back to demo routes when
// no Mapbox token is configured so the flow is usable without a backend.

import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { ElevationGraph } from '@/components/elevation-graph';
import { RouteCard } from '@/components/route-card';
import { RouteMap } from '@/components/route-map';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { VehiclePicker } from '@/components/vehicle-picker';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { demoPlan } from '@/lib/demo';
import { geocode, isMapboxConfigured } from '@/lib/mapbox';
import { planRoutes } from '@/lib/planner';
import type { PlannedRoute, Vehicle } from '@/lib/types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function Plan() {
  const colors = useTheme();
  const [origin, setOrigin] = useState('');
  const [dest, setDest] = useState('');
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  async function onFindRoutes() {
    setLoading(true);
    setExpanded(null);
    try {
      if (isMapboxConfigured) {
        const [o] = await geocode(origin);
        const [d] = await geocode(dest);
        if (!o || !d) {
          notify('Not found', 'Could not find one of those places. Try again.');
          return;
        }
        setRoutes(await planRoutes(o, d, vehicle));
      } else {
        // Demo mode — synthetic routes so the ranking + elevation UI is usable.
        setRoutes(demoPlan(vehicle));
      }
    } catch (err) {
      notify('Something went wrong', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Plan a ride</Text>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        Find the least-hilly way from A to B.
      </Text>

      {!isMapboxConfigured && (
        <Text style={[styles.banner, { color: colors.textSecondary }]}>
          Demo mode — set EXPO_PUBLIC_MAPBOX_TOKEN in .env for real routes.
        </Text>
      )}

      <TextField
        label="From"
        value={origin}
        onChangeText={setOrigin}
        placeholder="Start address or place"
        autoCapitalize="none"
      />
      <TextField
        label="To"
        value={dest}
        onChangeText={setDest}
        placeholder="Destination"
        autoCapitalize="none"
      />

      <VehiclePicker value={vehicle} onChange={setVehicle} />

      <Button label="Find routes" onPress={onFindRoutes} loading={loading} />

      {routes.length > 0 && (
        <Text style={[styles.resultsLabel, { color: colors.textSecondary }]}>
          {routes.length} routes · easiest first
        </Text>
      )}

      <View style={styles.list}>
        {routes.map((route, i) => (
          <View key={i} style={styles.routeBlock}>
            <RouteCard
              route={route}
              rank={i + 1}
              onPress={() => setExpanded(expanded === i ? null : i)}
            />
            {expanded === i && (
              <>
                <RouteMap coordinates={route.geometry.coordinates} />
                <ElevationGraph samples={route.profile} />
              </>
            )}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  caption: { fontSize: 14 },
  banner: { fontSize: 13, fontStyle: 'italic' },
  resultsLabel: { fontSize: 13, marginTop: Spacing.two },
  list: { gap: Spacing.three },
  routeBlock: { gap: Spacing.two },
});
