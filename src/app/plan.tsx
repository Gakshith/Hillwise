// Plan screen: enter origin + destination, pick a vehicle, and get routes ranked
// by hilliness with an expandable elevation graph + map. Signed-in riders can save
// a route. Falls back to demo routes when no Mapbox token is configured.
// Reached from the Explore screen's "Plan New" chip.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { ElevationGraph } from '@/components/elevation-graph';
import { RouteCard } from '@/components/route-card';
import { RouteMap } from '@/components/route-map';
import { RouteLegend } from '@/components/route-legend';
import { PlaceField } from '@/components/place-field';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { VehiclePicker } from '@/components/vehicle-picker';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setActiveRoute } from '@/lib/active-route';
import { demoPlan } from '@/lib/demo';
import { getCurrentLocation } from '@/lib/location';
import { geocode, isMapboxConfigured, reverseGeocode, type GeocodeResult } from '@/lib/mapbox';
import { planRoutes } from '@/lib/planner';
import { saveRoute } from '@/lib/routes';
import type { LngLat, PlannedRoute, Vehicle } from '@/lib/types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function PlanScreen() {
  const colors = useTheme();
  const { session } = useAuth();
  const queryClient = useQueryClient();

  const [origin, setOrigin] = useState('');
  const [dest, setDest] = useState('');
  const [originSel, setOriginSel] = useState<GeocodeResult | null>(null);
  const [destSel, setDestSel] = useState<GeocodeResult | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [endpoints, setEndpoints] = useState<{ o: GeocodeResult; d: GeocodeResult } | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [userLoc, setUserLoc] = useState<LngLat | null>(null);

  // Ask for the rider's location once so suggestions are biased to nearby places.
  useEffect(() => {
    getCurrentLocation().then(setUserLoc);
  }, []);

  const searchPlaces = useCallback(
    (q: string) => geocode(q, { proximity: userLoc ?? undefined }),
    [userLoc],
  );

  const saveMutation = useMutation({
    mutationFn: (route: PlannedRoute) => {
      if (!session?.user || !endpoints) throw new Error('Cannot save this route.');
      return saveRoute(session.user.id, {
        origin: endpoints.o,
        dest: endpoints.d,
        vehicle,
        route,
      });
    },
    onSuccess: (_data, route) => {
      setSavedIdx((prev) => new Set(prev).add(routes.indexOf(route)));
      queryClient.invalidateQueries({ queryKey: ['saved-routes'] });
    },
    onError: (err) => notify('Could not save', (err as Error).message),
  });

  async function onFindRoutes() {
    setLoading(true);
    setExpanded(null);
    setSavedIdx(new Set());
    setSearched(true);
    setRoutes([]);
    try {
      if (isMapboxConfigured) {
        // Prefer an explicitly chosen suggestion; otherwise geocode the typed text
        // (location-biased, same as the suggestions).
        const o = originSel ?? (await searchPlaces(origin))[0];
        const d = destSel ?? (await searchPlaces(dest))[0];
        if (!o || !d) {
          notify('Not found', 'Could not find one of those places. Try again.');
          return;
        }
        setEndpoints({ o, d });
        setRoutes(await planRoutes(o, d, vehicle));
      } else {
        setEndpoints(null);
        setRoutes(demoPlan(vehicle));
      }
    } catch (err) {
      notify('Something went wrong', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const canSave = !!session?.user && !!endpoints;

  async function onUseMyLocation() {
    const p = await getCurrentLocation();
    if (!p) {
      notify('Location unavailable', 'Allow location access to use this.');
      return;
    }
    const g = await reverseGeocode(p);
    if (g) {
      setOrigin(g.label);
      setOriginSel(g);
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

      <PlaceField
        label="From"
        value={origin}
        onChangeText={(t) => {
          setOrigin(t);
          setOriginSel(null);
        }}
        onSelect={setOriginSel}
        search={searchPlaces}
        placeholder="Start address or place"
        onUseMyLocation={onUseMyLocation}
      />
      <PlaceField
        label="To"
        value={dest}
        onChangeText={(t) => {
          setDest(t);
          setDestSel(null);
        }}
        onSelect={setDestSel}
        search={searchPlaces}
        placeholder="Destination"
      />

      <VehiclePicker value={vehicle} onChange={setVehicle} />

      <Button label="Find routes" onPress={onFindRoutes} loading={loading} />

      {routes.length > 0 && endpoints && (
        <Text style={[styles.resultsLabel, { color: colors.textSecondary }]}>
          {endpoints.o.label} → {endpoints.d.label}
        </Text>
      )}

      {routes.length > 0 && (
        <Text style={[styles.resultsLabel, { color: colors.textSecondary }]}>
          {routes.length} routes · easiest first
        </Text>
      )}

      {searched && !loading && routes.length === 0 && (
        <Text style={[styles.resultsLabel, { color: colors.textSecondary }]}>
          No routes found. Try different places.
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
                <RouteMap coordinates={route.geometry.coordinates} profile={route.profile} />
                <RouteLegend />
                <ElevationGraph samples={route.profile} />
                <Button
                  label="Start"
                  onPress={() => {
                    setActiveRoute(route);
                    router.push('/navigate');
                  }}
                />
                {canSave && (
                  <Button
                    label={savedIdx.has(i) ? 'Saved ✓' : 'Save route'}
                    variant="secondary"
                    disabled={savedIdx.has(i) || saveMutation.isPending}
                    loading={saveMutation.isPending}
                    onPress={() => saveMutation.mutate(route)}
                  />
                )}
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
