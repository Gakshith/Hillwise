# Planner Redesign ("Your Route") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the form-based `/plan` with a map-forward "Your Route" planner: a full-bleed map + floating left panel (web) / bottom sheet (mobile) with A/B waypoints, an activity dropdown, Search, Suggestions (Home / Current location / Saved places), and a Find-routes flow that draws ranked routes on the map and lists them as cards.

**Architecture:** `plan.tsx` becomes a full-bleed `PlannerMap` + overlay panel. Active-waypoint state lives in a pure tested `waypoints.ts`. Map clicks / suggestions / autocomplete fill the active waypoint. `planRoutes` (unchanged) produces ranked routes drawn on the map and listed as cards. A new profile "Home" address (migration `0017`) powers the Home suggestion.

**Tech Stack:** Expo Router, React Native (web/iOS/Android), TypeScript, `mapbox-gl` (web), `@tanstack/react-query`, Supabase, Jest. Reuses `PlaceField`, `planRoutes`, `getCurrentLocation`/`reverseGeocode`, `listSavedRoutes`, `RouteCard`/`ElevationGraph`/`RouteLegend`, `setActiveRoute`, `saveRoute`, `VEHICLE_OPTIONS`, and the `explore-map.web.tsx` mapbox patterns.

## Global Constraints

- Node ≥ 22.
- Table for routes is `public.saved_routes`; profile table is `public.profiles` (has `username, full_name, avatar_url, bio, default_vehicle`). Add home fields in this work.
- Migrations applied to the live project `rsjchyjyhxbpssfzobzf` via the Supabase Management API with `curl` + `$SUPABASE_ACCESS_TOKEN` (MCP runs unauthed here). `expo export` does NOT regenerate router types — after adding routes run a fresh `expo start`/copy `.expo/types/router.d.ts` if tsc complains about a path.
- Add NO new npm dependency.
- `PlaceField` props: `{ label, value, onChangeText, onSelect:(GeocodeResult)=>void, search:(q)=>Promise<GeocodeResult[]>, placeholder?, onUseMyLocation?:()=>Promise<void> }`. `GeocodeResult = { label, lng, lat }`.
- `planRoutes(origin: LngLat, dest: LngLat, vehicle: Vehicle): Promise<PlannedRoute[]>` ranked easiest-first. `PlannedRoute = { geometry: { coordinates: LngLat[]; distanceM; durationS }, profile: ElevationSample[], effort: { score; bucket: EffortBucket; stats } }`. `EffortBucket = 'Easy'|'Moderate'|'Hard'`.
- `VEHICLE_OPTIONS` from `@/lib/vehicles`: `{ value: Vehicle; label; icon }[]` (bike/ebike/scooter/walk). `vehicleLabel(v)`.
- Web full-bleed screens collapse to 0 height unless the root pins `height: useWindowDimensions().height` (Platform web). The headless preview can't render the GL map — verify chrome/fields/cards in preview, the full map in a real browser. Use the `ready`-state + `map.resize()` patterns from `explore-map.web.tsx`.
- TDD on logic; tsc clean + full jest green before every commit. Verify web via `expo export --platform web` (bundle) + a real-browser check.

---

## Phase 0 — Data + waypoint logic

### Task 0.1: Active-waypoint helper

**Files:**
- Create: `src/lib/waypoints.ts`
- Test: `src/lib/__tests__/waypoints.test.ts`

**Interfaces:**
- Produces:
  - `type Waypoint = { label: string; lng: number; lat: number } | null`
  - `type WaypointId = 'A' | 'B'`
  - `type WaypointsState = { A: Waypoint; B: Waypoint; active: WaypointId }`
  - `const emptyWaypoints: WaypointsState`
  - `setWaypoint(s, id, wp): WaypointsState`
  - `setActiveWaypoint(s, id): WaypointsState`
  - `applyToActive(s, wp): WaypointsState`
  - `swapWaypoints(s): WaypointsState`
  - `bothSet(s): boolean`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/waypoints.test.ts
import {
  emptyWaypoints, setWaypoint, setActiveWaypoint, applyToActive, swapWaypoints, bothSet,
} from '@/lib/waypoints';

const wp = (label: string) => ({ label, lng: -122, lat: 37 });

describe('waypoints', () => {
  it('starts empty with A active', () => {
    expect(emptyWaypoints.A).toBeNull();
    expect(emptyWaypoints.B).toBeNull();
    expect(emptyWaypoints.active).toBe('A');
  });
  it('setWaypoint sets the named slot', () => {
    const s = setWaypoint(emptyWaypoints, 'B', wp('dest'));
    expect(s.B?.label).toBe('dest');
    expect(s.A).toBeNull();
  });
  it('applyToActive fills the active slot', () => {
    const s = applyToActive(setActiveWaypoint(emptyWaypoints, 'B'), wp('here'));
    expect(s.B?.label).toBe('here');
    expect(s.A).toBeNull();
  });
  it('swap exchanges A and B', () => {
    let s = setWaypoint(emptyWaypoints, 'A', wp('a'));
    s = setWaypoint(s, 'B', wp('b'));
    const sw = swapWaypoints(s);
    expect(sw.A?.label).toBe('b');
    expect(sw.B?.label).toBe('a');
  });
  it('bothSet only when A and B present', () => {
    expect(bothSet(emptyWaypoints)).toBe(false);
    const s = setWaypoint(setWaypoint(emptyWaypoints, 'A', wp('a')), 'B', wp('b'));
    expect(bothSet(s)).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx jest waypoints`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// src/lib/waypoints.ts
// Pure A/B waypoint state for the route planner. The `active` slot is what a map
// click or a Suggestion fills.
export type Waypoint = { label: string; lng: number; lat: number } | null;
export type WaypointId = 'A' | 'B';
export type WaypointsState = { A: Waypoint; B: Waypoint; active: WaypointId };

export const emptyWaypoints: WaypointsState = { A: null, B: null, active: 'A' };

export function setWaypoint(s: WaypointsState, id: WaypointId, wp: Waypoint): WaypointsState {
  return { ...s, [id]: wp };
}

export function setActiveWaypoint(s: WaypointsState, id: WaypointId): WaypointsState {
  return { ...s, active: id };
}

export function applyToActive(s: WaypointsState, wp: Waypoint): WaypointsState {
  return { ...s, [s.active]: wp };
}

export function swapWaypoints(s: WaypointsState): WaypointsState {
  return { ...s, A: s.B, B: s.A };
}

export function bothSet(s: WaypointsState): boolean {
  return !!s.A && !!s.B;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx jest waypoints`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/waypoints.ts src/lib/__tests__/waypoints.test.ts
git commit -m "feat(planner): pure A/B waypoint state helper"
```

---

### Task 0.2: Migration `0017` — profile home address

**Files:**
- Create: `supabase/migrations/0017_profile_home.sql`

**Interfaces:**
- Produces: `profiles.home_label text`, `profiles.home_lng double precision`, `profiles.home_lat double precision`.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0017_profile_home.sql
-- Profile "Home" address powers the planner's Home suggestion. All additive.
alter table public.profiles
  add column if not exists home_label text,
  add column if not exists home_lng   double precision,
  add column if not exists home_lat   double precision;
```

- [ ] **Step 2: Apply via Management API**

```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0017_profile_home.sql)"
```

Expected: `[]` (no error).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0017_profile_home.sql
git commit -m "feat(planner): migration 0017 — profile home address"
```

---

### Task 0.3: Profile lib — home fields

**Files:**
- Modify: `src/lib/profile.ts`
- Test: `src/lib/__tests__/profile-home.test.ts`

**Interfaces:**
- Consumes: the Supabase client `supabase` from `@/lib/supabase`.
- Produces: `MyProfile` gains `homeLabel: string | null; homeLng: number | null; homeLat: number | null`. `ProfileUpdate` gains `homeLabel?`, `homeLng?`, `homeLat?`. `updateProfile` writes `home_label`/`home_lng`/`home_lat` when present.

- [ ] **Step 1: Write the failing test** (mirror existing `src/lib/__tests__` patterns; mock supabase)

```ts
// src/lib/__tests__/profile-home.test.ts
import { updateProfile } from '@/lib/profile';

const captured: any = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (row: any) => {
        Object.assign(captured, row);
        return { eq: async () => ({ error: null }) };
      },
    }),
  },
}));

it('updateProfile writes home fields', async () => {
  await updateProfile('u1', { homeLabel: 'Home', homeLng: -122.4, homeLat: 37.7 });
  expect(captured.home_label).toBe('Home');
  expect(captured.home_lng).toBe(-122.4);
  expect(captured.home_lat).toBe(37.7);
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx jest profile-home`
Expected: FAIL — home fields not written (`captured.home_label` undefined).

- [ ] **Step 3: Implement** — in `src/lib/profile.ts`:
  - Extend the `getMyProfile` select string to `'id, username, full_name, avatar_url, bio, default_vehicle, home_label, home_lng, home_lat'` and map `homeLabel: data.home_label, homeLng: data.home_lng, homeLat: data.home_lat` into the returned object; add those three to the `MyProfile` type (`string | null` / `number | null`).
  - Add to `ProfileUpdate`: `homeLabel?: string | null; homeLng?: number | null; homeLat?: number | null`.
  - In `updateProfile`, after the existing `if (patch.defaultVehicle !== undefined) ...` lines add:

```ts
  if (patch.homeLabel !== undefined) row.home_label = patch.homeLabel;
  if (patch.homeLng !== undefined) row.home_lng = patch.homeLng;
  if (patch.homeLat !== undefined) row.home_lat = patch.homeLat;
```

- [ ] **Step 4: Run to verify pass**

Run: `npx jest profile-home`
Expected: PASS.

- [ ] **Step 5: Typecheck + commit**

```bash
npx tsc --noEmit && git add src/lib/profile.ts src/lib/__tests__/profile-home.test.ts
git commit -m "feat(planner): profile lib carries home address fields"
```

---

### Task 0.4: Profile edit — Home address field

**Files:**
- Modify: `src/app/profile/edit.tsx`

**Interfaces:**
- Consumes: `MyProfile`/`updateProfile` (Task 0.3), `PlaceField`, `geocode`/`reverseGeocode`/`getCurrentLocation`.

- [ ] **Step 1:** Add state + load:
  - `const [home, setHome] = useState<{ label: string; lng: number; lat: number } | null>(null);`
  - In the profile-load effect, seed it: `if (profile.homeLabel != null && profile.homeLng != null && profile.homeLat != null) setHome({ label: profile.homeLabel, lng: profile.homeLng, lat: profile.homeLat });`
  - A controlled text value: `const [homeText, setHomeText] = useState('')` seeded from `profile.homeLabel ?? ''`.

- [ ] **Step 2:** Render a `PlaceField` below the existing fields:

```tsx
<PlaceField
  label="Home address"
  value={homeText}
  onChangeText={(t) => { setHomeText(t); setHome(null); }}
  onSelect={(p) => { setHome(p); setHomeText(p.label); }}
  search={(q) => geocode(q)}
  placeholder="Set your home for quick routing"
  onUseMyLocation={async () => {
    const loc = await getCurrentLocation();
    if (!loc) return;
    const g = await reverseGeocode(loc);
    if (g) { setHome(g); setHomeText(g.label); }
  }}
/>
```

- [ ] **Step 3:** In the save handler, include the home fields in the `updateProfile` patch:

```ts
homeLabel: home?.label ?? null,
homeLng: home?.lng ?? null,
homeLat: home?.lat ?? null,
```

- [ ] **Step 4: Verify** — `npx tsc --noEmit` clean; load `/profile/edit` in the preview, confirm the Home address field renders and autocompletes.

- [ ] **Step 5: Commit**

```bash
git add src/app/profile/edit.tsx
git commit -m "feat(planner): home address field on profile edit"
```

---

## Phase 1 — Panel shell (static map backdrop)

### Task 1.1: PlannerMap native/default fallback

**Files:**
- Create: `src/components/planner-map.tsx`

**Interfaces:**
- Produces `PlannerMapProps` (the shared type both platform files export) and a static `PlannerMap`:

```ts
export type PlannerMapProps = {
  a: import('@/lib/types').LngLat | null;
  b: import('@/lib/types').LngLat | null;
  routes: { id: string; coordinates: import('@/lib/types').LngLat[]; bucket: import('@/lib/types').EffortBucket }[];
  selectedId: string | null;
  basemap: 'outdoors' | 'satellite' | 'usgs';
  terrain: boolean;
  onMapClick: (p: import('@/lib/types').LngLat) => void;
  onSelect: (id: string | null) => void;
  onCycleBasemap: () => void;
  onToggleTerrain: () => void;
};
```

- [ ] **Step 1:** Static backdrop (mirror `explore-map.tsx`): center on `a` (or `b`, else SF), render a Mapbox static image when configured, else a flat color. Ignore overlays/interactions on native.

```tsx
// src/components/planner-map.tsx
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import type { EffortBucket, LngLat } from '@/lib/types';

export type PlannerMapProps = {
  a: LngLat | null;
  b: LngLat | null;
  routes: { id: string; coordinates: LngLat[]; bucket: EffortBucket }[];
  selectedId: string | null;
  basemap: 'outdoors' | 'satellite' | 'usgs';
  terrain: boolean;
  onMapClick: (p: LngLat) => void;
  onSelect: (id: string | null) => void;
  onCycleBasemap: () => void;
  onToggleTerrain: () => void;
};

export function PlannerMap({ a, b }: PlannerMapProps) {
  const c = a ?? b ?? { lng: -122.4194, lat: 37.7749 };
  if (!isMapboxConfigured) return <View style={[styles.fill, { backgroundColor: '#cfe3d6' }]} />;
  const uri =
    `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/` +
    `${c.lng},${c.lat},11,0/600x900?access_token=${MAPBOX_TOKEN}`;
  return (
    <View style={styles.fill}>
      <Image source={{ uri }} style={styles.fill} contentFit="cover" />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } });
```

- [ ] **Step 2:** `npx tsc --noEmit` clean. Commit.

```bash
git add src/components/planner-map.tsx
git commit -m "feat(planner): native static PlannerMap fallback"
```

---

### Task 1.2: PlannerMap web (Phase-1 stub) + rewrite plan.tsx panel

**Files:**
- Create: `src/components/planner-map.web.tsx` (Phase-1 stub: centered basemap + A/B markers, no route overlays yet)
- Rewrite: `src/app/plan.tsx`

**Interfaces:**
- Consumes: `PlannerMapProps` (1.1), `waypoints.ts` (0.1), `PlaceField`, `planRoutes`, `getCurrentLocation`/`reverseGeocode`, `geocode`, `listSavedRoutes`, `getMyProfile`, `VEHICLE_OPTIONS`/`vehicleLabel`, `RouteCard`/`ElevationGraph`/`RouteLegend`, `setActiveRoute`, `saveRoute`, `useAuth`.

- [ ] **Step 1:** `planner-map.web.tsx` Phase-1 stub — copy the init pattern from `explore-map.web.tsx` (import css, `mapboxgl.accessToken = MAPBOX_TOKEN`, create map on `mapbox://styles/mapbox/outdoors-v12`, center on `a ?? b ?? SF`). Add a green marker at `a` and red at `b` (recreated when they change). `map.on('click', e => onMapClick({lng,lat}))`. Export `PlannerMapProps` re-export + `PlannerMap`. Route overlays/basemap/terrain come in Phase 2.

- [ ] **Step 2:** Rewrite `src/app/plan.tsx` as the panel shell. Structure:
  - `const { height: winH } = useWindowDimensions();` root `<View style={[styles.fill, Platform.OS==='web' && { height: winH }]}>`.
  - State: `const [wp, setWp] = useState(emptyWaypoints)`, `const [vehicle, setVehicle] = useState<Vehicle>('bike')`, `const [routes, setRoutes] = useState<PlannedRoute[]>([])`, `const [selectedId, setSelectedId] = useState<string | null>(null)`, `const [expanded, setExpanded] = useState<number | null>(null)`, `const [loading, setLoading] = useState(false)`, `const [searched, setSearched] = useState(false)`, `const [basemap, setBasemap] = useState<'outdoors'|'satellite'|'usgs'>('outdoors')`, `const [terrain, setTerrain] = useState(false)`, `const [collapsed, setCollapsed] = useState(false)`, `const [text, setText] = useState({ A: '', B: '' })`.
  - Suggestions data: `const { data: profile } = useQuery({ queryKey:['my-profile', session?.user?.id], queryFn: () => getMyProfile(session!.user.id), enabled: !!session?.user })`; `const { data: saved } = useQuery({ queryKey:['saved-routes', session?.user?.id], queryFn: () => listSavedRoutes(session!.user.id), enabled: !!session?.user })`.
  - Helpers: `searchPlaces = (q) => geocode(q)`; `fillActive = (g) => { setWp(s => applyToActive(s, g)); setText(t => ({ ...t, [wpRef]: g.label })); }` — set the focused field's text. (Track focused field with `onFocus` on each PlaceField calling `setWp(s => setActiveWaypoint(s, 'A'|'B'))`.)
  - `routesForMap = routes.map((r, i) => ({ id: String(i), coordinates: r.geometry.coordinates, bucket: r.effort.bucket }))`.
  - `onFindRoutes`: guard `bothSet(wp)`; `setLoading(true); setSearched(true);` then `setRoutes(await planRoutes(wp.A!, wp.B!, vehicle))` (wrap in try/finally; on Mapbox-unconfigured fall back to `demoPlan(vehicle)` like the old screen). Reset `expanded`/`selectedId`.
  - Panel JSX (web floating top-left ≈340px / mobile bottom sheet), in order: header ("Your Route" + collapse arrow + X→`router.back()`); route-images strip (empty placeholder text, or top-3 `staticMapUrl` thumbs when `routes.length`); Waypoints row (label + swap button `setWp(swapWaypoints)` + activity dropdown rendering `VEHICLE_OPTIONS`); A `PlaceField` (label "A", value `text.A`, onFocus→active A, onSelect→`setWp(setWaypoint(...,'A'))` + set text); B `PlaceField` (label "B"); Search `PlaceField` (fills active); Suggestions list (Home row only if `profile?.homeLabel`, Current location row, Saved-places rows from distinct `saved` origins); `Find routes` button (disabled unless `bothSet`); results = ranked `RouteCard`s with the same expandable block as the old planner (`RouteMap`? no — map shows them; expand shows `RouteLegend` + `ElevationGraph` + Start + Save).
  - Render `<PlannerMap a={wp.A} b={wp.B} routes={routesForMap} selectedId={selectedId} basemap={basemap} terrain={terrain} onMapClick={(p)=>fillActive({label:'Selected location on map', ...p})} onSelect={setSelectedId} onCycleBasemap={()=>setBasemap(cycle)} onToggleTerrain={()=>setTerrain(t=>!t)} />` behind the panel.

  > NOTE: Saved-places rows — inspect `listSavedRoutes` return shape first (`src/lib/routes.ts`); map each to `{ label: <origin label>, lng: <origin lng>, lat: <origin lat> }`, dedupe by label. Keep to the first ~5.

- [ ] **Step 3: Verify (web)** — `expo export --platform web` builds; in a browser, `/plan` shows the map + "Your Route" panel; typing in A/B autocompletes; clicking the map fills the active field; Find routes lists cards. Use `preview_screenshot` for the panel (map may be blank in headless preview).

- [ ] **Step 4: Typecheck + tests + commit**

```bash
npx tsc --noEmit && npx jest
git add src/app/plan.tsx src/components/planner-map.web.tsx
git commit -m "feat(planner): Your Route panel — waypoints, activity, suggestions, find routes"
```

---

## Phase 2 — PlannerMap interactive (web)

### Task 2.1: Route overlays, effort colors, fit-bounds, basemap + terrain

**Files:**
- Modify: `src/components/planner-map.web.tsx`

**Interfaces:**
- Consumes: `PlannerMapProps`; reuses the `ready`-state + style-reload + `map.resize()` patterns from `explore-map.web.tsx`.

- [ ] **Step 1:** Add overlays:
  - A GeoJSON source `planner-routes` (FeatureCollection, one LineString per `routes[i]` with `{ id, bucket }`) + a line layer colored by bucket via a `match` expression on `bucket` (Easy `#4f8f3a`, Moderate `#c9772b`, Hard `#b23a3a`); selected id → width 7 + accent `#EA580C`, others width 4. Re-`setData` + paint update when `routes`/`selectedId` change.
  - A pins (green `#16A34A`) and B pins (red `#DC2626`) via DOM markers, recreated on `a`/`b` change.
  - Fit bounds to A+B (+ route coords) when they change: build a `LngLatBounds`, `map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 400 })`.
  - Use the `ready` state so overlays apply after style load; call `map.resize()` on size change.

- [ ] **Step 2:** Basemap + terrain controls (reuse Explore's approach):
  - A Layers button cycling `outdoors → satellite-streets → USGS raster` via `onCycleBasemap` (parent owns `basemap`; this file calls `map.setStyle` in a `basemap`-change effect that re-adds overlays on `style.load`, only when `basemap` differs from the applied one). "Try the new USGS Map!" tooltip on first mount.
  - A **Peaks** toggle button bound to `onToggleTerrain`; in a `terrain`-change effect, add a `mapbox-dem` raster-dem source (if absent) and `map.setTerrain(terrain ? { source: 'mapbox-dem', exaggeration: 1.4 } : null)`.
  - Selecting a route line (`map.on('click', 'planner-routes-line', ...)`) calls `onSelect(id)` and `stopPropagation` so it doesn't also set a waypoint.

- [ ] **Step 3: Verify (real browser)** — A/B pins drop, routes draw colored by effort, selecting a card highlights its line, Layers cycles basemaps incl. USGS, Peaks toggles 3D terrain. Screenshot.

- [ ] **Step 4: Commit**

```bash
git add src/components/planner-map.web.tsx
git commit -m "feat(planner): interactive map — A/B pins, effort-colored routes, fit-bounds, basemap + terrain"
```

> Native interactive map intentionally NOT implemented (static fallback). No task.

---

## Phase 3 — Polish

### Task 3.1: Route-images strip, collapse, empty/error states

**Files:**
- Modify: `src/app/plan.tsx`

- [ ] **Step 1:** Route-images strip: when `routes.length === 0` show three muted slots with "Route images will appear here"; else show up to 3 `staticMapUrl(routes[i].geometry.coordinates, { token: MAPBOX_TOKEN, width: 160, height: 120 })` thumbnails (tap → `setExpanded(i)` + `setSelectedId(String(i))`).
- [ ] **Step 2:** Collapse arrow: toggles `collapsed`; when collapsed, render only a thin bar + the arrow to expand (web). Mobile: collapse drops the sheet to a peek height.
- [ ] **Step 3:** Empty/error states: `searched && !loading && routes.length===0` → "No routes found. Try different places."; geolocation denied on Current location → a transient inline "Location unavailable" note; Home row hidden when `!profile?.homeLabel`.
- [ ] **Step 4: Verify + commit**

```bash
npx tsc --noEmit && npx jest
git add src/app/plan.tsx
git commit -m "feat(planner): route-images strip, collapse, empty/error states"
```

---

## Final verification

- [ ] `npx tsc --noEmit` clean.
- [ ] `npx jest` — full suite green (existing + waypoints + profile-home).
- [ ] `expo export --platform web` builds.
- [ ] Real browser: `/plan` from the Explore "Plan New" chip shows the "Your Route" panel + interactive map; A/B autocomplete + map-click + suggestions fill waypoints; Find routes draws effort-colored routes + lists cards; Start/Save work; Layers/Peaks work. Capture a screenshot to `../../Artifacts/`.
- [ ] Roadmap + `knowledge/`/memory updated.

## Self-review notes (resolved)

- **Spec coverage:** panel layout + waypoints + activity (1.2), suggestions incl. Home/Current/Saved (1.2 + 0.2–0.4), Find→map+cards (1.2/2.1), route-images strip + collapse + states (3.1), PlannerMap web+native (1.1/1.2/2.1), profile home (0.2–0.4), waypoint logic (0.1). All mapped.
- **Type consistency:** `WaypointsState`/`applyToActive`/`bothSet`, `PlannerMapProps` (`a`/`b`/`routes{id,coordinates,bucket}`/`basemap`/`terrain`), `PlannedRoute.effort.bucket`, `MyProfile.homeLabel/homeLng/homeLat` used identically across tasks.
- **Native:** interactive map omitted by design (static fallback) — flagged, not a gap.
