# Grade-Based Route Coloring + Live-Dot Fix — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Color route lines by uphill steepness (green→yellow→orange→red) on both the static and web-interactive maps, and make the follow-mode blue dot demonstrably move (with a simulate-movement option to verify on desktop).

**Architecture:** A new pure module `route-gradient.ts` turns a route's elevation `profile` into either colored polyline segments (static map) or `line-gradient` stops (web GL map). Rendering files consume it. A pure `sim-position.ts` advances a synthetic position along the route so movement is verifiable; `navigate.tsx` selects between real GPS and the simulator. Two file-disjoint streams (A: coloring, B: live dot); the one shared file `nav-map.web.tsx` is integrated last.

**Tech Stack:** Expo / React Native + react-native-web, TypeScript, Mapbox (Static Images API + Mapbox GL JS), Jest + @testing-library/react-native.

**Color constants (used throughout):** `GREEN='#16A34A'`, `YELLOW='#EAB308'`, `ORANGE='#F97316'`, `RED='#DC2626'`.
**Grade bands (uphill grade; flat and all downhill = green):** `≤0.03 green`, `≤0.06 yellow`, `≤0.10 orange`, `>0.10 red`.

---

## Stream A — Grade-based coloring

### Task 1: `route-gradient` — `gradeColor` + `gradeAt`

**Files:**
- Create: `src/lib/route-gradient.ts`
- Test: `src/lib/__tests__/route-gradient.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { gradeColor, gradeAt, GREEN, YELLOW, ORANGE, RED } from '@/lib/route-gradient';
import type { ElevationSample } from '@/lib/types';

describe('gradeColor', () => {
  it('maps grade bands to colors', () => {
    expect(gradeColor(0)).toBe(GREEN);
    expect(gradeColor(-0.2)).toBe(GREEN); // downhill = easy
    expect(gradeColor(0.05)).toBe(YELLOW);
    expect(gradeColor(0.08)).toBe(ORANGE);
    expect(gradeColor(0.15)).toBe(RED);
  });
});

describe('gradeAt', () => {
  const profile: ElevationSample[] = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 100, elevationM: 2 },   // 2% grade
    { distanceM: 200, elevationM: 22 },  // 20% grade
  ];
  it('returns the grade of the bracketing segment', () => {
    expect(gradeAt(profile, 50)).toBeCloseTo(0.02, 5);
    expect(gradeAt(profile, 150)).toBeCloseTo(0.2, 5);
  });
  it('clamps out-of-range distances', () => {
    expect(gradeAt(profile, -10)).toBeCloseTo(0.02, 5);
    expect(gradeAt(profile, 999)).toBeCloseTo(0.2, 5);
  });
  it('returns 0 for a degenerate profile', () => {
    expect(gradeAt([{ distanceM: 0, elevationM: 0 }], 10)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest route-gradient -t gradeColor`
Expected: FAIL — cannot find module `@/lib/route-gradient`.

- [ ] **Step 3: Write minimal implementation**

```ts
// Pure helpers that turn a route's elevation profile into map colors.
import type { ElevationSample, LngLat } from '@/lib/types';

export const GREEN = '#16A34A';
export const YELLOW = '#EAB308';
export const ORANGE = '#F97316';
export const RED = '#DC2626';

/** Color for a signed grade (uphill positive). Flat and all downhill = green. */
export function gradeColor(grade: number): string {
  if (grade <= 0.03) return GREEN;
  if (grade <= 0.06) return YELLOW;
  if (grade <= 0.1) return ORANGE;
  return RED;
}

/** Grade of the profile segment covering cumulative distance `distanceM` (clamped). */
export function gradeAt(profile: ElevationSample[], distanceM: number): number {
  if (profile.length < 2) return 0;
  const last = profile[profile.length - 1].distanceM;
  const d = Math.max(profile[0].distanceM, Math.min(distanceM, last));
  for (let i = 1; i < profile.length; i++) {
    if (d <= profile[i].distanceM) {
      const run = profile[i].distanceM - profile[i - 1].distanceM;
      if (run <= 0) return 0;
      return (profile[i].elevationM - profile[i - 1].elevationM) / run;
    }
  }
  return 0;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest route-gradient`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/route-gradient.ts src/lib/__tests__/route-gradient.test.ts
git commit -m "feat(routing): grade→color helpers (gradeColor, gradeAt)"
```

---

### Task 2: `route-gradient` — `colorSegments`

**Files:**
- Modify: `src/lib/route-gradient.ts`
- Test: `src/lib/__tests__/route-gradient.test.ts`

- [ ] **Step 1: Write the failing test** (append)

```ts
import { colorSegments } from '@/lib/route-gradient';
import type { LngLat } from '@/lib/types';

describe('colorSegments', () => {
  // ~111m per 0.001° lat. 4 legs: flat, flat, steep, steep.
  const coords: LngLat[] = [
    { lng: 0, lat: 0 },
    { lng: 0, lat: 0.001 },
    { lng: 0, lat: 0.002 },
    { lng: 0, lat: 0.003 },
    { lng: 0, lat: 0.004 },
  ];
  const profile = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 222, elevationM: 2 },   // flat
    { distanceM: 444, elevationM: 60 },  // steep
  ];
  it('merges consecutive same-color legs into runs and joins them', () => {
    const segs = colorSegments(coords, profile);
    expect(segs.length).toBe(2);
    expect(segs[0].color).toBe(GREEN);
    expect(segs[1].color).toBe(RED);
    // runs share the boundary vertex so the lines visually connect
    const lastOfFirst = segs[0].coords[segs[0].coords.length - 1];
    expect(segs[1].coords[0]).toEqual(lastOfFirst);
  });
  it('returns [] for <2 coordinates', () => {
    expect(colorSegments([{ lng: 0, lat: 0 }], profile)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest route-gradient -t colorSegments`
Expected: FAIL — `colorSegments` is not a function.

- [ ] **Step 3: Write minimal implementation** (append to `route-gradient.ts`)

```ts
const EARTH_R = 6371000;
function haversine(a: LngLat, b: LngLat): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

export type ColorSegment = { coords: LngLat[]; color: string };

/** Split a polyline into runs of one color each, by per-leg grade from the profile. */
export function colorSegments(coords: LngLat[], profile: ElevationSample[]): ColorSegment[] {
  if (coords.length < 2) return [];
  const runs: ColorSegment[] = [];
  let cum = 0;
  let current: ColorSegment | null = null;
  for (let i = 1; i < coords.length; i++) {
    const legLen = haversine(coords[i - 1], coords[i]);
    const color = gradeColor(gradeAt(profile, cum + legLen / 2));
    cum += legLen;
    if (!current || current.color !== color) {
      current = { coords: [coords[i - 1], coords[i]], color };
      runs.push(current);
    } else {
      current.coords.push(coords[i]);
    }
  }
  return runs;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest route-gradient`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/route-gradient.ts src/lib/__tests__/route-gradient.test.ts
git commit -m "feat(routing): colorSegments — split polyline into grade-colored runs"
```

---

### Task 3: `route-gradient` — `gradientStops`

**Files:**
- Modify: `src/lib/route-gradient.ts`
- Test: `src/lib/__tests__/route-gradient.test.ts`

- [ ] **Step 1: Write the failing test** (append)

```ts
import { gradientStops } from '@/lib/route-gradient';

describe('gradientStops', () => {
  const profile = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 100, elevationM: 1 },    // 1% -> green
    { distanceM: 200, elevationM: 30 },   // 29% -> red
  ];
  it('returns merged step stops starting at t=0 with strictly increasing t', () => {
    const stops = gradientStops(profile, 200);
    expect(stops[0].t).toBe(0);
    expect(stops[0].color).toBe(GREEN);
    expect(stops.some((s) => s.color === RED)).toBe(true);
    for (let i = 1; i < stops.length; i++) expect(stops[i].t).toBeGreaterThan(stops[i - 1].t);
  });
  it('returns a single green stop for a degenerate profile', () => {
    expect(gradientStops([{ distanceM: 0, elevationM: 0 }], 0)).toEqual([{ t: 0, color: GREEN }]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest route-gradient -t gradientStops`
Expected: FAIL — `gradientStops` is not a function.

- [ ] **Step 3: Write minimal implementation** (append)

```ts
export type GradientStop = { t: number; color: string };

/** Normalized [0,1] color stops for Mapbox GL `line-gradient` (step style). */
export function gradientStops(profile: ElevationSample[], totalDistanceM: number): GradientStop[] {
  if (profile.length < 2 || totalDistanceM <= 0) return [{ t: 0, color: gradeColor(0) }];
  const stops: GradientStop[] = [];
  for (let i = 1; i < profile.length; i++) {
    const run = profile[i].distanceM - profile[i - 1].distanceM;
    if (run <= 0) continue;
    const color = gradeColor((profile[i].elevationM - profile[i - 1].elevationM) / run);
    const t = Math.min(1, Math.max(0, profile[i - 1].distanceM / totalDistanceM));
    if (stops.length === 0) stops.push({ t: 0, color });
    else if (stops[stops.length - 1].color !== color) {
      stops.push({ t: Math.max(t, stops[stops.length - 1].t + 1e-4), color });
    }
  }
  if (stops.length === 0) return [{ t: 0, color: gradeColor(0) }];
  if (stops[0].t !== 0) stops[0] = { t: 0, color: stops[0].color };
  return stops;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest route-gradient`
Expected: PASS (all route-gradient tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/route-gradient.ts src/lib/__tests__/route-gradient.test.ts
git commit -m "feat(routing): gradientStops for Mapbox GL line-gradient"
```

---

### Task 4: Static map — multi-color FeatureCollection

**Files:**
- Modify: `src/lib/static-map.ts`
- Test: `src/lib/__tests__/static-map.test.ts`

- [ ] **Step 1: Write the failing test** (append to existing file)

```ts
import { GREEN, RED } from '@/lib/route-gradient';

describe('staticMapUrl with colored segments', () => {
  it('emits a FeatureCollection containing each segment stroke color', () => {
    const url = staticMapUrl(
      [{ lng: 0, lat: 0 }, { lng: 0, lat: 0.004 }],
      {
        token: 'tok',
        segments: [
          { coords: [{ lng: 0, lat: 0 }, { lng: 0, lat: 0.002 }], color: GREEN },
          { coords: [{ lng: 0, lat: 0.002 }, { lng: 0, lat: 0.004 }], color: RED },
        ],
      },
    );
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('FeatureCollection');
    expect(decoded).toContain(GREEN);
    expect(decoded).toContain(RED);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest static-map -t "colored segments"`
Expected: FAIL — output has no `FeatureCollection` / colors.

- [ ] **Step 3: Implement.** In `static-map.ts`, extend `StaticMapOptions` and branch `staticMapUrl`:

```ts
import type { ColorSegment } from '@/lib/route-gradient';

type StaticMapOptions = {
  token: string;
  width?: number;
  height?: number;
  style?: string;
  stroke?: string;            // hex without '#'
  segments?: ColorSegment[];  // when present, draw multi-color FeatureCollection
};
```

Replace the body that builds `geojson`/`overlay` with:

```ts
  const width = opts.width ?? 640;
  const height = opts.height ?? 360;
  const style = opts.style ?? 'mapbox/outdoors-v12';

  let overlayJson: object;
  if (opts.segments && opts.segments.length > 0) {
    const budget = Math.max(2, Math.floor(120 / opts.segments.length));
    overlayJson = {
      type: 'FeatureCollection',
      features: opts.segments.map((s) => ({
        type: 'Feature',
        properties: { stroke: s.color, 'stroke-width': 4 },
        geometry: {
          type: 'LineString',
          coordinates: capCoordinates(s.coords, budget).map((c) => [c.lng, c.lat]),
        },
      })),
    };
  } else {
    overlayJson = {
      type: 'Feature',
      properties: { stroke: `#${opts.stroke ?? 'EA580C'}`, 'stroke-width': 4 },
      geometry: {
        type: 'LineString',
        coordinates: capCoordinates(coords, 100).map((c) => [c.lng, c.lat]),
      },
    };
  }

  const overlay = `geojson(${encodeURIComponent(JSON.stringify(overlayJson))})`;
  return (
    `https://api.mapbox.com/styles/v1/${style}/static/${overlay}` +
    `/auto/${width}x${height}@2x?padding=40&access_token=${opts.token}`
  );
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest static-map`
Expected: PASS (existing single-color test still green — back-compat preserved).

- [ ] **Step 5: Commit**

```bash
git add src/lib/static-map.ts src/lib/__tests__/static-map.test.ts
git commit -m "feat(map): static map renders multi-color grade segments"
```

---

### Task 5: `RouteMap` profile wiring + `RouteLegend` component

**Files:**
- Modify: `src/components/route-map.tsx`
- Create: `src/components/route-legend.tsx`

- [ ] **Step 1: `RouteMap` — accept `profile` and color when present.** Add import and prop:

```ts
import { colorSegments } from '@/lib/route-gradient';
import type { ElevationSample, LngLat } from '@/lib/types';
```

Change the signature to add `profile?: ElevationSample[]`, and build the URL with segments:

```ts
export function RouteMap({
  coordinates,
  profile,
  height = 200,
}: {
  coordinates: LngLat[];
  profile?: ElevationSample[];
  height?: number;
}) {
```

Replace the `staticMapUrl(...)` call with:

```ts
  const segments =
    profile && profile.length > 1 && coordinates.length > 1
      ? colorSegments(coordinates, profile)
      : undefined;

  const uri = staticMapUrl(coordinates, {
    token: MAPBOX_TOKEN,
    width: 640,
    height: Math.round(height * 2),
    segments,
  });
```

- [ ] **Step 2: Create `RouteLegend`** — a small themed legend chip:

```tsx
// Compact legend explaining the grade color scale on route maps.
import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { GREEN, YELLOW, ORANGE, RED } from '@/lib/route-gradient';

const ITEMS: { color: string; label: string }[] = [
  { color: GREEN, label: 'Flat' },
  { color: YELLOW, label: 'Slope' },
  { color: ORANGE, label: 'Climb' },
  { color: RED, label: 'Steep' },
];

export function RouteLegend() {
  const colors = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      {ITEMS.map((it) => (
        <View key={it.label} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: it.color }]} />
          <Text style={[styles.label, { color: colors.textSecondary }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { fontSize: 12 },
});
```

> Note: confirm `colors.backgroundElement`, `colors.border`, `colors.textSecondary`, and `Spacing.one/two` exist in `src/constants/theme.ts` (they are used in `navigate.tsx`/`route-map.tsx`). If a token name differs, match the existing name.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/components/route-map.tsx src/components/route-legend.tsx
git commit -m "feat(map): RouteMap grade coloring + RouteLegend"
```

---

### Task 6: Wire profile + legend into route-detail and native nav

**Files:**
- Modify: the route-detail screen that renders `<RouteMap>` (find with the command below; likely `src/app/detail/[id].tsx`)
- Modify: `src/components/nav-map.tsx` (native fallback)

- [ ] **Step 1: Locate the detail usage**

Run: `grep -rn "RouteMap" src/app`
Expected: the route-detail screen that has the route object in scope.

- [ ] **Step 2: Pass `profile` and render the legend in route-detail.** Where `<RouteMap coordinates={...} />` is rendered, add `profile={route.profile}` (use the in-scope route's profile field name — confirm via the file) and render `<RouteLegend />` beneath/over the map. Import `RouteLegend` from `@/components/route-legend`.

- [ ] **Step 3: Native nav passes profile through.** In `src/components/nav-map.tsx`, extend props and forward to `RouteMap`:

```tsx
import type { ElevationSample, LngLat } from '@/lib/types';

type NavMapProps = {
  coordinates: LngLat[];
  position: LngLat | null;
  followKey?: number;
  profile?: ElevationSample[];
  distanceM?: number;
};

export function NavMap({ coordinates, profile }: NavMapProps) {
  const colors = useTheme();
  return (
    <View style={styles.fill}>
      <RouteMap coordinates={coordinates} profile={profile} height={420} />
      {/* ...existing note... */}
    </View>
  );
}
```

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(map): wire grade profile + legend into route detail and native nav"
```

---

## Stream B — Live dot

### Task 7: `sim-position` — advance along route

**Files:**
- Create: `src/lib/sim-position.ts`
- Test: `src/lib/__tests__/sim-position.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { advanceAlong } from '@/lib/sim-position';
import type { LngLat } from '@/lib/types';

const coords: LngLat[] = [
  { lng: 0, lat: 0 },
  { lng: 0, lat: 0.001 },   // ~111m
  { lng: 0, lat: 0.002 },   // ~222m total
];

describe('advanceAlong', () => {
  it('returns the first point at distance 0', () => {
    expect(advanceAlong(coords, 0)).toEqual(coords[0]);
  });
  it('returns the last point past the end', () => {
    expect(advanceAlong(coords, 1e6)).toEqual(coords[coords.length - 1]);
  });
  it('interpolates within a leg and advances monotonically toward the end', () => {
    const a = advanceAlong(coords, 55);
    const b = advanceAlong(coords, 165);
    expect(a.lat).toBeGreaterThan(0);
    expect(b.lat).toBeGreaterThan(a.lat);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest sim-position`
Expected: FAIL — cannot find module `@/lib/sim-position`.

- [ ] **Step 3: Write minimal implementation**

```ts
// Synthetic position that moves along a route polyline — lets follow mode be
// verified on desktop where real GPS never moves.
import type { LngLat } from '@/lib/types';

const EARTH_R = 6371000;
function haversine(a: LngLat, b: LngLat): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

/** Point at cumulative distance `distanceM` along the polyline (clamped to the ends). */
export function advanceAlong(coords: LngLat[], distanceM: number): LngLat {
  if (coords.length === 0) return { lng: 0, lat: 0 };
  if (coords.length === 1 || distanceM <= 0) return coords[0];
  let remaining = distanceM;
  for (let i = 1; i < coords.length; i++) {
    const legLen = haversine(coords[i - 1], coords[i]);
    if (remaining <= legLen) {
      const t = legLen > 0 ? remaining / legLen : 0;
      return {
        lng: coords[i - 1].lng + (coords[i].lng - coords[i - 1].lng) * t,
        lat: coords[i - 1].lat + (coords[i].lat - coords[i - 1].lat) * t,
      };
    }
    remaining -= legLen;
  }
  return coords[coords.length - 1];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest sim-position`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sim-position.ts src/lib/__tests__/sim-position.test.ts
git commit -m "feat(nav): advanceAlong — synthetic position along a route"
```

---

### Task 8: `use-watch-location` regression test (pipeline proof)

**Files:**
- Test: `src/hooks/__tests__/use-watch-location.test.ts`

> Purpose: prove the watch → state pipeline returns the latest position, isolating whether the live-dot bug is in the data pipeline or environmental (static desktop GPS).

- [ ] **Step 1: Write the test**

```ts
import { renderHook, act, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { useWatchLocation } from '@/hooks/use-watch-location';

jest.mock('expo-location');

describe('useWatchLocation', () => {
  it('returns the latest watched position', async () => {
    let emit: (loc: any) => void = () => {};
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.watchPositionAsync as jest.Mock).mockImplementation(async (_opts, cb) => {
      emit = cb;
      return { remove: jest.fn() };
    });

    const { result } = renderHook(() => useWatchLocation());
    await waitFor(() => expect(Location.watchPositionAsync).toHaveBeenCalled());

    act(() => emit({ coords: { longitude: 1, latitude: 2 } }));
    await waitFor(() => expect(result.current).toEqual({ lng: 1, lat: 2 }));

    act(() => emit({ coords: { longitude: 3, latitude: 4 } }));
    await waitFor(() => expect(result.current).toEqual({ lng: 3, lat: 4 }));
  });
});
```

- [ ] **Step 2: Run the test**

Run: `npx jest use-watch-location`
Expected: PASS. If it FAILS, the pipeline is the bug — fix `use-watch-location.ts` until green before continuing. (`Location.Accuracy` may need a value in the mock; if so add `(Location as any).Accuracy = { High: 4 };` at the top of the test.)

- [ ] **Step 3: Commit**

```bash
git add src/hooks/__tests__/use-watch-location.test.ts
git commit -m "test(nav): regression test for useWatchLocation latest-position"
```

---

### Task 9: Navigate — simulate-movement toggle + source selection

**Files:**
- Modify: `src/app/navigate.tsx`

- [ ] **Step 1: Add a simulated-position source and a toggle.** Import the simulator and `isMapboxConfigured`:

```ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { advanceAlong } from '@/lib/sim-position';
import { isMapboxConfigured } from '@/lib/mapbox';
```

Inside `Navigate`, after `const realPosition = useWatchLocation();` (rename the existing `useWatchLocation()` call to `realPosition`), add a simulator that advances along the route when enabled:

```ts
  const realPosition = useWatchLocation();
  const [simulate, setSimulate] = useState(false);
  const [simPos, setSimPos] = useState<LngLat | null>(null);

  useEffect(() => {
    if (!simulate || !route) {
      setSimPos(null);
      return;
    }
    const start = Date.now();
    const SPEED = 8; // m/s
    const id = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      setSimPos(advanceAlong(route.geometry.coordinates, elapsed * SPEED));
    }, 1000);
    return () => clearInterval(id);
  }, [simulate, route]);

  const position = simulate ? simPos : realPosition;
```

Add `LngLat` to the type import from `@/lib/types` if not present.

- [ ] **Step 2: Pass profile + distance to `NavMap`** (for coloring) and add the toggle UI. Update the `<NavMap>` usage:

```tsx
      <NavMap
        coordinates={route.geometry.coordinates}
        position={position}
        followKey={followKey}
        profile={route.profile}
        distanceM={route.geometry.distanceM}
      />
```

Add a small toggle button next to "Recenter" (visible only when GPS isn't moving — show it whenever Mapbox is unconfigured OR always; simplest: always show in this screen). Place after the Recenter `Pressable`:

```tsx
      <Pressable
        onPress={() => setSimulate((s) => !s)}
        style={[
          styles.recenter,
          { top: insets.top + Spacing.three + 52, backgroundColor: colors.backgroundElement },
        ]}
        accessibilityLabel={simulate ? 'Stop simulating movement' : 'Simulate movement'}>
        <Ionicons name={simulate ? 'pause' : 'play'} size={20} color={colors.accent} />
      </Pressable>
```

- [ ] **Step 3: Render the legend over the map.** Import `RouteLegend` and place it above the stats panel:

```tsx
import { RouteLegend } from '@/components/route-legend';
// ...inside the returned view, before the stats panel:
      <View style={[styles.legend, { bottom: insets.bottom + 180 }]}>
        <RouteLegend />
      </View>
```

Add to styles: `legend: { position: 'absolute', left: Spacing.three }`.

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/navigate.tsx
git commit -m "feat(nav): simulate-movement toggle + grade coloring/legend on Navigate"
```

---

## Shared file (lead integrates last)

### Task 10: `nav-map.web.tsx` — line-gradient + dot integration

**Files:**
- Modify: `src/components/nav-map.web.tsx`

- [ ] **Step 1: Extend props** to receive coloring data:

```ts
import type { ElevationSample, LngLat } from '@/lib/types';
import { gradientStops } from '@/lib/route-gradient';

type NavMapProps = {
  coordinates: LngLat[];
  position: LngLat | null;
  followKey?: number;
  profile?: ElevationSample[];
  distanceM?: number;
};

export function NavMap({ coordinates, position, followKey, profile, distanceM }: NavMapProps) {
```

- [ ] **Step 2: Enable line metrics and apply the gradient.** In the `map.on('load', …)` handler, change the source to set `lineMetrics: true`, then build the paint from stops:

```ts
      map.addSource('route', {
        type: 'geojson',
        lineMetrics: true,
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: coordinates.map((c) => [c.lng, c.lat]),
          },
        },
      });

      const stops =
        profile && profile.length > 1 && distanceM
          ? gradientStops(profile, distanceM)
          : [{ t: 0, color: '#EA580C' }];

      const paint: mapboxgl.LinePaint = { 'line-width': 5 };
      if (stops.length > 1) {
        const expr: any = ['step', ['line-progress'], stops[0].color];
        for (let i = 1; i < stops.length; i++) expr.push(stops[i].t, stops[i].color);
        paint['line-gradient'] = expr;
      } else {
        paint['line-color'] = stops[0].color;
      }

      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint,
      });
```

Keep the existing `fitBounds` block.

> Note: the init effect runs once with `[]` deps (camera should not re-init on prop change). `profile`/`distanceM` are stable per active route, so reading them in the one-time `load` handler is correct here.

- [ ] **Step 3: Verify the dot effect.** Confirm the existing position effect (creates the marker once, then `markerRef.current.setLngLat(...)` on each `position` change, plus `map.easeTo`) is intact. With Task 8 proving the pipeline and Task 9's simulator feeding real position changes, the dot will move. Only change this effect if reproduction (below) shows it broken.

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/nav-map.web.tsx
git commit -m "feat(nav): web route line colored by grade (line-gradient)"
```

---

### Task 11: Reproduce + full verification gate

**Files:** none (verification only)

- [ ] **Step 1: Unit + type + build gate**

Run: `npm test && npm run typecheck && npm run export:web`
Expected: all green; web export writes `dist/`.

- [ ] **Step 2: Browser reproduction of the dot.** Start the web dev server, plan a route, open Navigate, toggle **Simulate** on, and confirm the blue dot moves and the camera follows. Capture a screenshot. If the dot does NOT move even under simulation, debug `nav-map.web.tsx` position effect / `navigate.tsx` source selection (systematic-debugging) until it does.

- [ ] **Step 3: Browser check of coloring.** Confirm the route line shows multiple colors (green/yellow/orange/red) on a hilly route and the legend renders, on both the route-detail map and the Navigate map. Capture a screenshot.

- [ ] **Step 4: Commit any fixes** discovered during verification, then stop for review.

---

## Self-review notes

- **Spec coverage:** coloring module (T1–T3), static render (T4–T6), web render (T10), legend (T5/T6/T9), reproduce-first + simulator + pipeline test (T7–T9, T11). All spec sections mapped.
- **Type consistency:** `ColorSegment`, `GradientStop`, `gradeColor`, `gradeAt`, `colorSegments`, `gradientStops`, `advanceAlong` defined once in T1–T3/T7 and consumed with the same signatures in T4–T6, T9, T10.
- **Shared-file safety:** only Task 10 (lead) edits `nav-map.web.tsx`; Streams A and B touch disjoint files.
- **Open confirmations during execution:** exact route-detail file path (T6 step 1) and theme token names (T5 note).
