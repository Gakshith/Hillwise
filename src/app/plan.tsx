// "Your Route" planner: a full-bleed map with a floating panel (web) / bottom sheet
// (mobile) for A/B waypoints, activity, search, suggestions, and ranked results. The
// focused/active waypoint is filled by a map click or a Suggestion. Reached from the
// Explore "Plan New" chip.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { ElevationGraph } from '@/components/elevation-graph';
import { PlaceField } from '@/components/place-field';
import { PlannerMap } from '@/components/planner-map';
import { RouteCard } from '@/components/route-card';
import { RouteLegend } from '@/components/route-legend';
import { Button } from '@/components/ui/button';
import { VehiclePicker } from '@/components/vehicle-picker';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setActiveRoute } from '@/lib/active-route';
import { demoPlan } from '@/lib/demo';
import { getCurrentLocation } from '@/lib/location';
import { geocode, isMapboxConfigured, MAPBOX_TOKEN, reverseGeocode } from '@/lib/mapbox';
import { planRoutes } from '@/lib/planner';
import { getMyProfile } from '@/lib/profile';
import { listSavedRoutes, saveRoute } from '@/lib/routes';
import { staticMapUrl } from '@/lib/static-map';
import type { LngLat, PlannedRoute, Vehicle } from '@/lib/types';
import {
  bothSet,
  emptyWaypoints,
  setActiveWaypoint,
  setWaypoint,
  swapWaypoints,
  type WaypointId,
} from '@/lib/waypoints';

const BASEMAPS: ('outdoors' | 'satellite' | 'usgs')[] = ['outdoors', 'satellite', 'usgs'];

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

type Place = { label: string; lng: number; lat: number };

export default function PlannerScreen() {
  const colors = useTheme();
  const { session } = useAuth();
  const { height: winH } = useWindowDimensions();

  const [wp, setWp] = useState(emptyWaypoints);
  const [text, setText] = useState<{ A: string; B: string }>({ A: '', B: '' });
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [endpoints, setEndpoints] = useState<{ o: Place; d: Place } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [basemap, setBasemap] = useState<'outdoors' | 'satellite' | 'usgs'>('outdoors');
  const [terrain, setTerrain] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const userId = session?.user?.id;
  const { data: profile } = useQuery({
    queryKey: ['my-profile', userId],
    queryFn: () => getMyProfile(userId as string),
    enabled: !!userId,
  });
  const { data: saved } = useQuery({
    queryKey: ['saved-routes', userId],
    queryFn: () => listSavedRoutes(userId as string),
    enabled: !!userId,
  });

  // Distinct saved-route start points for the "Saved places" suggestions.
  const savedPlaces: Place[] = [];
  const seen = new Set<string>();
  for (const r of saved ?? []) {
    if (seen.has(r.origin_label)) continue;
    seen.add(r.origin_label);
    savedPlaces.push({ label: r.origin_label, lng: r.origin_lng, lat: r.origin_lat });
    if (savedPlaces.length >= 5) break;
  }

  function setSlot(slot: WaypointId, place: Place) {
    setText((t) => ({ ...t, [slot]: place.label }));
    setWp((prev) => {
      const ns = setWaypoint(prev, slot, place);
      const other: WaypointId = slot === 'A' ? 'B' : 'A';
      return ns[other] ? ns : setActiveWaypoint(ns, other);
    });
  }

  // Fill whichever waypoint is active (map click / suggestion), then advance.
  function fillActive(place: Place) {
    setSlot(wp.active, place);
  }

  async function onCurrentLocation() {
    const loc = await getCurrentLocation();
    if (!loc) {
      notify('Location unavailable', 'Allow location access to use this.');
      return;
    }
    const g = await reverseGeocode(loc);
    fillActive(g ?? { label: 'Current location', lng: loc.lng, lat: loc.lat });
  }

  async function onFindRoutes() {
    if (!bothSet(wp)) return;
    setLoading(true);
    setSearched(true);
    setExpanded(null);
    setSelectedId(null);
    setSavedIdx(new Set());
    setRoutes([]);
    try {
      if (isMapboxConfigured) {
        const o = wp.A!;
        const d = wp.B!;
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
  const routesForMap = routes.map((r, i) => ({
    id: String(i),
    coordinates: r.geometry.coordinates,
    bucket: r.effort.bucket,
  }));

  const SuggestionRow = ({
    icon,
    title,
    subtitle,
    onPress,
  }: {
    icon: any;
    title: string;
    subtitle?: string;
    onPress: () => void;
  }) => (
    <Pressable onPress={onPress} style={styles.sugRow}>
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '600' }}>{title}</Text>
        {subtitle ? (
          <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );

  const panel = (
    <View style={[styles.panel, { backgroundColor: colors.backgroundElement }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>Your Route</Text>
        <View style={styles.headBtns}>
          <Pressable onPress={() => setCollapsed(true)} hitSlop={8}>
            <Ionicons name="chevron-back" size={20} color={colors.textSecondary} />
          </Pressable>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Route images strip */}
      <View style={styles.imagesRow}>
        {routes.length === 0 ? (
          <View style={[styles.imagePlaceholder, { borderColor: colors.border }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center' }}>
              Route images will appear here
            </Text>
          </View>
        ) : (
          routes.slice(0, 3).map((r, i) => (
            <Pressable
              key={i}
              onPress={() => {
                setExpanded(i);
                setSelectedId(String(i));
              }}
              style={[styles.imageSlot, { backgroundColor: colors.border }]}>
              <Image
                source={
                  isMapboxConfigured && r.geometry.coordinates.length
                    ? { uri: staticMapUrl(r.geometry.coordinates, { token: MAPBOX_TOKEN, width: 160, height: 120 }) }
                    : undefined
                }
                style={styles.imageSlot}
                contentFit="cover"
              />
            </Pressable>
          ))
        )}
      </View>

      <ScrollView style={styles.body} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
        {/* Waypoints header + reorder + activity */}
        <View style={styles.wpHead}>
          <Text style={[styles.section, { color: colors.text }]}>Waypoints</Text>
          <Pressable onPress={() => setWp(swapWaypoints)} hitSlop={8}>
            <Ionicons name="swap-vertical" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
        <VehiclePicker value={vehicle} onChange={setVehicle} />

        <Pressable onPress={() => setWp((s) => setActiveWaypoint(s, 'A'))}>
          <PlaceField
            label={`A${wp.active === 'A' ? '  ·  setting on map' : ''}`}
            value={text.A}
            onChangeText={(t) => {
              setText((s) => ({ ...s, A: t }));
              setWp((s) => setWaypoint(setActiveWaypoint(s, 'A'), 'A', null));
            }}
            onSelect={(p) => setSlot('A', p)}
            search={(q) => geocode(q)}
            placeholder="Selected location on map"
          />
        </Pressable>
        <Pressable onPress={() => setWp((s) => setActiveWaypoint(s, 'B'))}>
          <PlaceField
            label={`B${wp.active === 'B' ? '  ·  setting on map' : ''}`}
            value={text.B}
            onChangeText={(t) => {
              setText((s) => ({ ...s, B: t }));
              setWp((s) => setWaypoint(setActiveWaypoint(s, 'B'), 'B', null));
            }}
            onSelect={(p) => setSlot('B', p)}
            search={(q) => geocode(q)}
            placeholder="Enter Destination"
          />
        </Pressable>

        {/* Suggestions */}
        <Text style={[styles.section, { color: colors.textSecondary, marginTop: 4 }]}>Suggestions</Text>
        {profile?.homeLabel && profile.homeLng != null && profile.homeLat != null && (
          <SuggestionRow
            icon="home"
            title="Home"
            subtitle={profile.homeLabel}
            onPress={() =>
              fillActive({ label: profile.homeLabel!, lng: profile.homeLng!, lat: profile.homeLat! })
            }
          />
        )}
        <SuggestionRow icon="navigate" title="Current location" onPress={onCurrentLocation} />
        {savedPlaces.map((p) => (
          <SuggestionRow key={p.label} icon="bookmark" title={p.label} onPress={() => fillActive(p)} />
        ))}

        <Button label="Find routes" onPress={onFindRoutes} loading={loading} disabled={!bothSet(wp)} />

        {searched && !loading && routes.length === 0 && (
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
            No routes found. Try different places.
          </Text>
        )}

        {/* Results */}
        {routes.map((route, i) => (
          <View key={i} style={{ gap: 8 }}>
            <RouteCard
              route={route}
              rank={i + 1}
              onPress={() => {
                setExpanded(expanded === i ? null : i);
                setSelectedId(String(i));
              }}
            />
            {expanded === i && (
              <>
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
                    disabled={savedIdx.has(i)}
                    onPress={async () => {
                      try {
                        await saveRoute(session!.user.id, {
                          origin: endpoints!.o,
                          dest: endpoints!.d,
                          vehicle,
                          route,
                        });
                        setSavedIdx((prev) => new Set(prev).add(i));
                      } catch (err) {
                        notify('Could not save', (err as Error).message);
                      }
                    }}
                  />
                )}
              </>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.fill, Platform.OS === 'web' && { height: winH }]}>
      <PlannerMap
        a={wp.A}
        b={wp.B}
        routes={routesForMap}
        selectedId={selectedId}
        basemap={basemap}
        terrain={terrain}
        onMapClick={(p: LngLat) =>
          fillActive({ label: 'Selected location on map', lng: p.lng, lat: p.lat })
        }
        onSelect={(id) => {
          setSelectedId(id);
          if (id != null) setExpanded(Number(id));
        }}
        onCycleBasemap={() => setBasemap((b) => BASEMAPS[(BASEMAPS.indexOf(b) + 1) % BASEMAPS.length])}
        onToggleTerrain={() => setTerrain((t) => !t)}
      />
      {collapsed ? (
        <Pressable
          onPress={() => setCollapsed(false)}
          style={[styles.reopen, { backgroundColor: colors.backgroundElement }]}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      ) : Platform.OS === 'web' ? (
        <View style={styles.webPanelWrap}>{panel}</View>
      ) : (
        <View style={styles.sheet}>{panel}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  webPanelWrap: { position: 'absolute', top: 16, left: 16, bottom: 16, width: 340 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '70%' },
  reopen: {
    position: 'absolute',
    top: 24,
    left: 0,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderTopRightRadius: Radii.md,
    borderBottomRightRadius: Radii.md,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  panel: {
    flex: 1,
    borderRadius: Radii.lg,
    padding: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headBtns: { flexDirection: 'row', gap: 14 },
  title: { fontSize: 20, fontWeight: '800' },
  imagesRow: { flexDirection: 'row', gap: 8 },
  imageSlot: { width: 96, height: 72, borderRadius: Radii.md, overflow: 'hidden' },
  imagePlaceholder: {
    flex: 1,
    height: 72,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  body: { flex: 1 },
  wpHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { fontSize: 14, fontWeight: '700' },
  sugRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
});
