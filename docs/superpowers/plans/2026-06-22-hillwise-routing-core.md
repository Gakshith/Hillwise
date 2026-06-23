# HillWise Routing Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the pure, fully-tested routing core that turns a start/destination + vehicle into 2–3 routes ranked by hilliness, each with an elevation profile and effort score — no UI.

**Architecture:** A set of focused, dependency-injected TypeScript modules under `src/lib/`. Pure logic (units, effort, elevation math) is unit-tested with fixtures; network clients (Mapbox geocoding/directions, Terrain-RGB elevation) take an injectable `fetch`/tile-fetcher so they test deterministically with mocks; an orchestrator (`planner.ts`) wires them together; Supabase persistence (`routes.ts`) is tested against a mocked client. This layer produces working software: given A→B + vehicle, it returns ranked `PlannedRoute[]`.

**Tech Stack:** TypeScript, Jest (jest-expo preset), Mapbox APIs (Geocoding, Directions, Terrain-RGB tiles), `upng-js` (cross-platform PNG decode), Supabase.

---

## File Structure

- `src/lib/types.ts` — shared domain types (LngLat, Vehicle, samples, stats, results).
- `src/lib/units.ts` — metric↔imperial conversion + stat formatting (pure).
- `src/lib/effort.ts` — `computeRouteStats`, per-vehicle `scoreEffort`, `rankRoutes` (pure).
- `src/lib/elevation.ts` — `decodeTerrainRgb`, `sampleCoordinates`, `getElevationProfile(coords, fetchTile)`.
- `src/lib/mapbox.ts` — `isMapboxConfigured`, `geocode`, `getRouteAlternatives` (injectable fetch).
- `src/lib/planner.ts` — `planRoutes(...)` orchestrator (injectable deps).
- `src/lib/routes.ts` — Supabase `saved_routes` data access.
- `supabase/migrations/0002_routes.sql` — `saved_routes` table + RLS + `profiles.default_vehicle`.
- Tests live in `src/lib/__tests__/*.test.ts`.

---

### Task 1: Set up Jest (jest-expo)

**Files:**
- Modify: `package.json` (add `test` script + `jest` config)
- Create: `babel.config.js` (only if missing)
- Test: `src/lib/__tests__/sanity.test.ts`

- [ ] **Step 1: Install test dependencies**

Run:
```bash
npx expo install jest-expo
npm install --save-dev jest @types/jest
```

- [ ] **Step 2: Ensure `babel.config.js` exists**

If `babel.config.js` is absent, create it:
```js
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
```

- [ ] **Step 3: Add Jest config + script to `package.json`**

Add to `"scripts"`: `"test": "jest"`. Add this top-level `"jest"` key:
```json
"jest": {
  "preset": "jest-expo",
  "transformIgnorePatterns": [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@supabase/.*|@rnmapbox/.*))"
  ]
}
```

- [ ] **Step 4: Write a sanity test**

`src/lib/__tests__/sanity.test.ts`:
```ts
describe('test harness', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Run it and verify it passes**

Run: `npm test -- --silent`
Expected: 1 passing test.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json babel.config.js src/lib/__tests__/sanity.test.ts
git commit -m "test: set up jest-expo testing"
```

---

### Task 2: Domain types + units

**Files:**
- Create: `src/lib/types.ts`
- Create: `src/lib/units.ts`
- Test: `src/lib/__tests__/units.test.ts`

- [ ] **Step 1: Create the shared types**

`src/lib/types.ts`:
```ts
export type LngLat = { lng: number; lat: number };

export type Vehicle = 'bike' | 'ebike' | 'scooter' | 'walk';

/** A point along a route: cumulative distance from start + elevation. */
export type ElevationSample = { distanceM: number; elevationM: number };

/** A candidate route returned by directions. */
export type RouteGeometry = {
  coordinates: LngLat[];
  distanceM: number;
  durationS: number;
};

export type RouteStats = {
  distanceM: number;
  ascentM: number;
  descentM: number;
  maxGrade: number; // fraction, e.g. 0.12 = 12%
  avgGrade: number; // fraction over uphill segments
};

export type EffortBucket = 'Easy' | 'Moderate' | 'Hard';

export type EffortResult = {
  score: number; // 0–100
  bucket: EffortBucket;
  stats: RouteStats;
};

export type PlannedRoute = {
  geometry: RouteGeometry;
  profile: ElevationSample[];
  effort: EffortResult;
};
```

- [ ] **Step 2: Write the failing units test**

`src/lib/__tests__/units.test.ts`:
```ts
import { metersToFeet, metersToMiles, formatStat } from '@/lib/units';

describe('units', () => {
  it('converts meters to feet', () => {
    expect(metersToFeet(100)).toBeCloseTo(328.084, 2);
  });

  it('converts meters to miles', () => {
    expect(metersToMiles(1609.344)).toBeCloseTo(1, 5);
  });

  it('formats a headline stat string in imperial', () => {
    expect(formatStat(4506, 125)).toBe('2.8 mi · 410 ft climb');
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm test -- units --silent`
Expected: FAIL — cannot find module `@/lib/units`.

- [ ] **Step 4: Implement `units.ts`**

`src/lib/units.ts`:
```ts
const FEET_PER_METER = 3.28084;
const METERS_PER_MILE = 1609.344;

export function metersToFeet(m: number): number {
  return m * FEET_PER_METER;
}

export function metersToMiles(m: number): number {
  return m / METERS_PER_MILE;
}

/** "2.8 mi · 410 ft climb" from distance + ascent in meters. */
export function formatStat(distanceM: number, ascentM: number): string {
  const miles = metersToMiles(distanceM).toFixed(1);
  const feet = Math.round(metersToFeet(ascentM));
  return `${miles} mi · ${feet} ft climb`;
}
```

- [ ] **Step 5: Run it to verify it passes**

Run: `npm test -- units --silent`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add src/lib/types.ts src/lib/units.ts src/lib/__tests__/units.test.ts
git commit -m "feat: domain types + unit conversion helpers"
```

---

### Task 3: Effort engine — route stats

**Files:**
- Create: `src/lib/effort.ts`
- Test: `src/lib/__tests__/effort-stats.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/effort-stats.test.ts`:
```ts
import { computeRouteStats } from '@/lib/effort';
import type { ElevationSample } from '@/lib/types';

const samples: ElevationSample[] = [
  { distanceM: 0, elevationM: 0 },
  { distanceM: 100, elevationM: 10 }, // +10 over 100 → 10% grade
  { distanceM: 200, elevationM: 5 }, // -5 over 100 → -5% grade
  { distanceM: 300, elevationM: 5 }, // flat
];

describe('computeRouteStats', () => {
  it('totals ascent, descent, and grades', () => {
    const stats = computeRouteStats(samples);
    expect(stats.distanceM).toBe(300);
    expect(stats.ascentM).toBeCloseTo(10, 5);
    expect(stats.descentM).toBeCloseTo(5, 5);
    expect(stats.maxGrade).toBeCloseTo(0.1, 5);
  });

  it('is safe for an empty/single-sample route', () => {
    expect(computeRouteStats([]).distanceM).toBe(0);
    expect(computeRouteStats([{ distanceM: 0, elevationM: 0 }]).ascentM).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- effort-stats --silent`
Expected: FAIL — cannot find module `@/lib/effort`.

- [ ] **Step 3: Implement `computeRouteStats` in `effort.ts`**

`src/lib/effort.ts`:
```ts
import type { ElevationSample, RouteStats } from '@/lib/types';

export function computeRouteStats(samples: ElevationSample[]): RouteStats {
  let ascentM = 0;
  let descentM = 0;
  let maxGrade = 0;
  let uphillGradeSum = 0;
  let uphillCount = 0;

  for (let i = 1; i < samples.length; i++) {
    const run = samples[i].distanceM - samples[i - 1].distanceM;
    const rise = samples[i].elevationM - samples[i - 1].elevationM;
    if (run <= 0) continue;
    const grade = rise / run;
    if (rise > 0) {
      ascentM += rise;
      uphillGradeSum += grade;
      uphillCount += 1;
      if (grade > maxGrade) maxGrade = grade;
    } else {
      descentM += -rise;
    }
  }

  const distanceM = samples.length ? samples[samples.length - 1].distanceM : 0;
  const avgGrade = uphillCount ? uphillGradeSum / uphillCount : 0;
  return { distanceM, ascentM, descentM, maxGrade, avgGrade };
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- effort-stats --silent`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/effort.ts src/lib/__tests__/effort-stats.test.ts
git commit -m "feat: route elevation stats (ascent/descent/grade)"
```

---

### Task 4: Effort engine — per-vehicle scoring + ranking

**Files:**
- Modify: `src/lib/effort.ts`
- Test: `src/lib/__tests__/effort-score.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/effort-score.test.ts`:
```ts
import { scoreEffort, rankRoutes, VEHICLE_PROFILES } from '@/lib/effort';
import type { ElevationSample } from '@/lib/types';

const flat: ElevationSample[] = [
  { distanceM: 0, elevationM: 50 },
  { distanceM: 500, elevationM: 50 },
];
const hilly: ElevationSample[] = [
  { distanceM: 0, elevationM: 0 },
  { distanceM: 250, elevationM: 40 }, // 16% climb
  { distanceM: 500, elevationM: 40 },
];

describe('scoreEffort', () => {
  it('rates a flat route Easy with a low score', () => {
    const r = scoreEffort(flat, 'bike');
    expect(r.score).toBeLessThan(10);
    expect(r.bucket).toBe('Easy');
  });

  it('rates a hilly route harder than the same route on an e-bike', () => {
    const bike = scoreEffort(hilly, 'bike');
    const ebike = scoreEffort(hilly, 'ebike');
    expect(bike.score).toBeGreaterThan(ebike.score);
  });

  it('defines profiles for every vehicle, e-bike easiest uphill', () => {
    expect(VEHICLE_PROFILES.ebike.uphillK).toBeLessThan(VEHICLE_PROFILES.bike.uphillK);
    expect(Object.keys(VEHICLE_PROFILES).sort()).toEqual(
      ['bike', 'ebike', 'scooter', 'walk'],
    );
  });
});

describe('rankRoutes', () => {
  it('orders routes easiest-first by effort score', () => {
    const routes = [
      { id: 'hard', samples: hilly },
      { id: 'easy', samples: flat },
    ];
    const ranked = rankRoutes(routes, 'bike', (r) => r.samples);
    expect(ranked.map((r) => r.item.id)).toEqual(['easy', 'hard']);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- effort-score --silent`
Expected: FAIL — `scoreEffort`/`rankRoutes`/`VEHICLE_PROFILES` not exported.

- [ ] **Step 3: Implement scoring + ranking in `effort.ts`**

Append to `src/lib/effort.ts`:
```ts
import type { EffortBucket, EffortResult, Vehicle } from '@/lib/types';

type VehicleProfile = { uphillK: number; downhillRelief: number };

// Higher uphillK = steeper climbs hurt more. e-bike lowest (motor assist).
export const VEHICLE_PROFILES: Record<Vehicle, VehicleProfile> = {
  bike: { uphillK: 6.0, downhillRelief: 1.5 },
  ebike: { uphillK: 1.5, downhillRelief: 0.5 },
  scooter: { uphillK: 3.0, downhillRelief: 1.0 },
  walk: { uphillK: 4.0, downhillRelief: 0.8 },
};

function bucketFor(score: number): EffortBucket {
  if (score < 25) return 'Easy';
  if (score < 60) return 'Moderate';
  return 'Hard';
}

/** Grade-adjusted "effort cost" of a route, normalized to a 0–100 score. */
export function scoreEffort(samples: ElevationSample[], vehicle: Vehicle): EffortResult {
  const profile = VEHICLE_PROFILES[vehicle];
  const stats = computeRouteStats(samples);

  let cost = 0;
  for (let i = 1; i < samples.length; i++) {
    const run = samples[i].distanceM - samples[i - 1].distanceM;
    const rise = samples[i].elevationM - samples[i - 1].elevationM;
    if (run <= 0) continue;
    const grade = rise / run;
    const k = grade >= 0 ? profile.uphillK : profile.downhillRelief;
    const factor = Math.max(0.3, 1 + k * grade);
    cost += run * factor;
  }

  const ratio = stats.distanceM > 0 ? cost / stats.distanceM : 1;
  const score = Math.min(100, Math.max(0, Math.round((ratio - 1) * 100)));
  return { score, bucket: bucketFor(score), stats };
}

export type RankedRoute<T> = { item: T; effort: EffortResult };

/** Rank arbitrary items easiest-first, given a way to read their samples. */
export function rankRoutes<T>(
  items: T[],
  vehicle: Vehicle,
  getSamples: (item: T) => ElevationSample[],
): RankedRoute<T>[] {
  return items
    .map((item) => ({ item, effort: scoreEffort(getSamples(item), vehicle) }))
    .sort((a, b) => a.effort.score - b.effort.score);
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- effort-score --silent`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/effort.ts src/lib/__tests__/effort-score.test.ts
git commit -m "feat: per-vehicle effort scoring + route ranking"
```

---

### Task 5: Elevation — Terrain-RGB decode + coordinate sampling

**Files:**
- Create: `src/lib/elevation.ts`
- Test: `src/lib/__tests__/elevation-core.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/elevation-core.test.ts`:
```ts
import { decodeTerrainRgb, sampleCoordinates } from '@/lib/elevation';
import type { LngLat } from '@/lib/types';

describe('decodeTerrainRgb', () => {
  // Mapbox Terrain-RGB: height = -10000 + ((R*65536 + G*256 + B) * 0.1)
  it('decodes sea level (0 m)', () => {
    expect(decodeTerrainRgb(1, 134, 160)).toBeCloseTo(0, 1);
  });
  it('decodes a positive elevation', () => {
    // value 100500 → 50 m
    expect(decodeTerrainRgb(1, 136, 116)).toBeCloseTo(50, 1);
  });
});

describe('sampleCoordinates', () => {
  const line: LngLat[] = [
    { lng: 0, lat: 0 },
    { lng: 0, lat: 0.01 }, // ~1.11 km north
  ];
  it('resamples a polyline to roughly even spacing', () => {
    const pts = sampleCoordinates(line, 300); // ~300 m spacing
    expect(pts.length).toBeGreaterThanOrEqual(4);
    expect(pts[0]).toEqual(line[0]);
    expect(pts[pts.length - 1].lat).toBeCloseTo(0.01, 4);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- elevation-core --silent`
Expected: FAIL — cannot find module `@/lib/elevation`.

- [ ] **Step 3: Implement decode + sampling in `elevation.ts`**

`src/lib/elevation.ts`:
```ts
import type { LngLat } from '@/lib/types';

/** Mapbox Terrain-RGB elevation decode (meters). */
export function decodeTerrainRgb(r: number, g: number, b: number): number {
  return -10000 + (r * 65536 + g * 256 + b) * 0.1;
}

const EARTH_R = 6371000; // m

function haversine(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

function lerp(a: LngLat, b: LngLat, t: number): LngLat {
  return { lng: a.lng + (b.lng - a.lng) * t, lat: a.lat + (b.lat - a.lat) * t };
}

/** Resample a polyline to ~`spacingM` spacing, always keeping the endpoints. */
export function sampleCoordinates(coords: LngLat[], spacingM: number): LngLat[] {
  if (coords.length < 2) return [...coords];
  const out: LngLat[] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const segLen = haversine(coords[i - 1], coords[i]);
    const steps = Math.max(1, Math.floor(segLen / spacingM));
    for (let s = 1; s <= steps; s++) {
      out.push(lerp(coords[i - 1], coords[i], s / steps));
    }
  }
  return out;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- elevation-core --silent`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/elevation.ts src/lib/__tests__/elevation-core.test.ts
git commit -m "feat: terrain-rgb decode + polyline resampling"
```

---

### Task 6: Elevation — build the profile from tiles

**Files:**
- Modify: `src/lib/elevation.ts`
- Test: `src/lib/__tests__/elevation-profile.test.ts`

- [ ] **Step 1: Install the PNG decoder**

Run: `npm install upng-js && npm install --save-dev @types/upng-js`
(If `@types/upng-js` is unavailable, add `declare module 'upng-js';` to `src/lib/upng.d.ts`.)

- [ ] **Step 2: Write the failing test**

`src/lib/__tests__/elevation-profile.test.ts`:
```ts
import { getElevationProfile } from '@/lib/elevation';
import type { LngLat } from '@/lib/types';

// Inject a fake elevation reader so the test is deterministic (no tiles fetched).
const coords: LngLat[] = [
  { lng: -122.42, lat: 37.77 },
  { lng: -122.41, lat: 37.78 },
];

describe('getElevationProfile', () => {
  it('returns cumulative-distance samples with elevations', async () => {
    const fakeElevations = (pts: LngLat[]) =>
      Promise.resolve(pts.map((_, i) => 10 + i)); // 10,11,12...
    const profile = await getElevationProfile(coords, {
      spacingM: 400,
      readElevations: fakeElevations,
    });
    expect(profile.length).toBeGreaterThanOrEqual(2);
    expect(profile[0].distanceM).toBe(0);
    expect(profile[0].elevationM).toBe(10);
    // distance is strictly increasing
    for (let i = 1; i < profile.length; i++) {
      expect(profile[i].distanceM).toBeGreaterThan(profile[i - 1].distanceM);
    }
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm test -- elevation-profile --silent`
Expected: FAIL — `getElevationProfile` not exported.

- [ ] **Step 4: Implement `getElevationProfile` + the real tile reader**

Append to `src/lib/elevation.ts`:
```ts
import UPNG from 'upng-js';
import type { ElevationSample } from '@/lib/types';

const TILE_SIZE = 256;
const ZOOM = 14; // ~good resolution for city routing

type ReadElevations = (points: LngLat[]) => Promise<number[]>;

export type ElevationOptions = {
  spacingM?: number;
  readElevations?: ReadElevations;
};

function cumulativeDistances(points: LngLat[]): number[] {
  const dists = [0];
  for (let i = 1; i < points.length; i++) {
    dists.push(dists[i - 1] + haversine(points[i - 1], points[i]));
  }
  return dists;
}

/** Build an elevation profile for a route polyline. */
export async function getElevationProfile(
  coords: LngLat[],
  opts: ElevationOptions = {},
): Promise<ElevationSample[]> {
  const spacingM = opts.spacingM ?? 100;
  const readElevations = opts.readElevations ?? readElevationsFromMapbox;
  const points = sampleCoordinates(coords, spacingM);
  const elevations = await readElevations(points);
  const dists = cumulativeDistances(points);
  return points.map((_, i) => ({
    distanceM: dists[i],
    elevationM: elevations[i] ?? elevations[i - 1] ?? 0,
  }));
}

function lngLatToTilePixel(p: LngLat, zoom: number) {
  const n = 2 ** zoom;
  const x = ((p.lng + 180) / 360) * n;
  const latRad = (p.lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    tx: Math.floor(x),
    ty: Math.floor(y),
    px: Math.floor((x - Math.floor(x)) * TILE_SIZE),
    py: Math.floor((y - Math.floor(y)) * TILE_SIZE),
  };
}

// Real reader: fetch Terrain-RGB tiles and decode the pixel under each point.
// Tiles are cached per (tx,ty) so a route reuses them. Token comes from mapbox.ts.
async function readElevationsFromMapbox(points: LngLat[]): Promise<number[]> {
  const { MAPBOX_TOKEN } = await import('@/lib/mapbox');
  const cache = new Map<string, Uint8Array>();

  async function tileRgba(tx: number, ty: number): Promise<Uint8Array> {
    const key = `${tx}/${ty}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const url =
      `https://api.mapbox.com/v4/mapbox.terrain-rgb/${ZOOM}/${tx}/${ty}@2x.pngraw` +
      `?access_token=${MAPBOX_TOKEN}`;
    const res = await fetch(url);
    const buf = new Uint8Array(await res.arrayBuffer());
    const img = UPNG.decode(buf);
    const rgba = new Uint8Array(UPNG.toRGBA8(img)[0]);
    cache.set(key, rgba);
    return rgba;
  }

  const out: number[] = [];
  for (const p of points) {
    const { tx, ty, px, py } = lngLatToTilePixel(p, ZOOM);
    const rgba = await tileRgba(tx, ty);
    // @2x tiles are 512px wide; scale pixel coords accordingly.
    const size = Math.sqrt(rgba.length / 4);
    const idx = (Math.floor(py * (size / TILE_SIZE)) * size +
      Math.floor(px * (size / TILE_SIZE))) * 4;
    out.push(decodeTerrainRgb(rgba[idx], rgba[idx + 1], rgba[idx + 2]));
  }
  return out;
}
```

- [ ] **Step 5: Run it to verify it passes**

Run: `npm test -- elevation-profile --silent`
Expected: PASS (1 test). The real Mapbox reader is not exercised here (injected fake used).

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/elevation.ts src/lib/__tests__/elevation-profile.test.ts
git commit -m "feat: elevation profile from Terrain-RGB tiles (injectable reader)"
```

---

### Task 7: Mapbox config + geocoding

**Files:**
- Create: `src/lib/mapbox.ts`
- Test: `src/lib/__tests__/mapbox-geocode.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/mapbox-geocode.test.ts`:
```ts
import { geocode } from '@/lib/mapbox';

describe('geocode', () => {
  it('maps a Mapbox geocoding response to {label,lng,lat}', async () => {
    const fakeFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          { place_name: 'Twin Peaks, SF', center: [-122.4477, 37.7544] },
        ],
      }),
    });
    const results = await geocode('twin peaks', { fetchFn: fakeFetch as any });
    expect(results[0]).toEqual({
      label: 'Twin Peaks, SF',
      lng: -122.4477,
      lat: 37.7544,
    });
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it('returns [] for an empty query without calling the network', async () => {
    const fakeFetch = jest.fn();
    expect(await geocode('  ', { fetchFn: fakeFetch as any })).toEqual([]);
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- mapbox-geocode --silent`
Expected: FAIL — cannot find module `@/lib/mapbox`.

- [ ] **Step 3: Implement config + `geocode` in `mapbox.ts`**

`src/lib/mapbox.ts`:
```ts
import type { LngLat } from '@/lib/types';

export const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '';
export const isMapboxConfigured = MAPBOX_TOKEN.length > 0;

const BASE = 'https://api.mapbox.com';
type FetchFn = typeof fetch;

export type GeocodeResult = { label: string } & LngLat;

export async function geocode(
  query: string,
  opts: { fetchFn?: FetchFn } = {},
): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (!q) return [];
  const fetchFn = opts.fetchFn ?? fetch;
  const url =
    `${BASE}/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json` +
    `?limit=5&access_token=${MAPBOX_TOKEN}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Geocoding failed: ${res.status}`);
  const data = (await res.json()) as {
    features: { place_name: string; center: [number, number] }[];
  };
  return data.features.map((f) => ({
    label: f.place_name,
    lng: f.center[0],
    lat: f.center[1],
  }));
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- mapbox-geocode --silent`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/mapbox.ts src/lib/__tests__/mapbox-geocode.test.ts
git commit -m "feat: mapbox config guard + geocoding client"
```

---

### Task 8: Mapbox — route alternatives (directions)

**Files:**
- Modify: `src/lib/mapbox.ts`
- Test: `src/lib/__tests__/mapbox-directions.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/mapbox-directions.test.ts`:
```ts
import { getRouteAlternatives } from '@/lib/mapbox';

describe('getRouteAlternatives', () => {
  it('parses Mapbox directions routes into RouteGeometry[]', async () => {
    const fakeFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [
          {
            distance: 4506.2,
            duration: 1200.5,
            geometry: {
              coordinates: [
                [-122.42, 37.77],
                [-122.41, 37.78],
              ],
            },
          },
        ],
      }),
    });
    const routes = await getRouteAlternatives(
      { lng: -122.42, lat: 37.77 },
      { lng: -122.41, lat: 37.78 },
      { fetchFn: fakeFetch as any },
    );
    expect(routes).toHaveLength(1);
    expect(routes[0].distanceM).toBeCloseTo(4506.2, 1);
    expect(routes[0].coordinates[0]).toEqual({ lng: -122.42, lat: 37.77 });
    const calledUrl = (fakeFetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('/directions/v5/mapbox/cycling/');
    expect(calledUrl).toContain('alternatives=true');
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- mapbox-directions --silent`
Expected: FAIL — `getRouteAlternatives` not exported.

- [ ] **Step 3: Implement `getRouteAlternatives` in `mapbox.ts`**

Append to `src/lib/mapbox.ts`:
```ts
import type { RouteGeometry } from '@/lib/types';

export async function getRouteAlternatives(
  origin: LngLat,
  dest: LngLat,
  opts: { fetchFn?: FetchFn } = {},
): Promise<RouteGeometry[]> {
  const fetchFn = opts.fetchFn ?? fetch;
  const coords = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  const url =
    `${BASE}/directions/v5/mapbox/cycling/${coords}` +
    `?alternatives=true&geometries=geojson&overview=full` +
    `&access_token=${MAPBOX_TOKEN}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Directions failed: ${res.status}`);
  const data = (await res.json()) as {
    routes: {
      distance: number;
      duration: number;
      geometry: { coordinates: [number, number][] };
    }[];
  };
  return data.routes.map((r) => ({
    distanceM: r.distance,
    durationS: r.duration,
    coordinates: r.geometry.coordinates.map(([lng, lat]) => ({ lng, lat })),
  }));
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- mapbox-directions --silent`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/lib/mapbox.ts src/lib/__tests__/mapbox-directions.test.ts
git commit -m "feat: mapbox cycling directions with alternatives"
```

---

### Task 9: Planner — orchestrate plan → ranked routes

**Files:**
- Create: `src/lib/planner.ts`
- Test: `src/lib/__tests__/planner.test.ts`

- [ ] **Step 1: Write the failing test**

`src/lib/__tests__/planner.test.ts`:
```ts
import { planRoutes } from '@/lib/planner';
import type { LngLat, RouteGeometry } from '@/lib/types';

const origin: LngLat = { lng: -122.42, lat: 37.77 };
const dest: LngLat = { lng: -122.41, lat: 37.78 };

const flatRoute: RouteGeometry = {
  distanceM: 800,
  durationS: 200,
  coordinates: [origin, dest],
};
const hillyRoute: RouteGeometry = {
  distanceM: 600,
  durationS: 180,
  coordinates: [origin, dest],
};

describe('planRoutes', () => {
  it('returns routes ranked easiest-first with effort + profile', async () => {
    const ranked = await planRoutes(origin, dest, 'bike', {
      getRoutes: async () => [hillyRoute, flatRoute],
      // flat route → constant elevation; hilly route → big climb
      getProfile: async (route) =>
        route === flatRoute
          ? [
              { distanceM: 0, elevationM: 20 },
              { distanceM: 800, elevationM: 20 },
            ]
          : [
              { distanceM: 0, elevationM: 0 },
              { distanceM: 300, elevationM: 60 },
              { distanceM: 600, elevationM: 60 },
            ],
    });
    expect(ranked).toHaveLength(2);
    expect(ranked[0].geometry).toBe(flatRoute); // easiest first
    expect(ranked[0].effort.bucket).toBe('Easy');
    expect(ranked[1].effort.score).toBeGreaterThan(ranked[0].effort.score);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- planner --silent`
Expected: FAIL — cannot find module `@/lib/planner`.

- [ ] **Step 3: Implement `planRoutes` in `planner.ts`**

`src/lib/planner.ts`:
```ts
import { scoreEffort } from '@/lib/effort';
import { getElevationProfile } from '@/lib/elevation';
import { getRouteAlternatives } from '@/lib/mapbox';
import type {
  ElevationSample,
  LngLat,
  PlannedRoute,
  RouteGeometry,
  Vehicle,
} from '@/lib/types';

export type PlannerDeps = {
  getRoutes?: (o: LngLat, d: LngLat) => Promise<RouteGeometry[]>;
  getProfile?: (route: RouteGeometry) => Promise<ElevationSample[]>;
};

/** Geocode-free: take coords + vehicle → ranked PlannedRoute[]. */
export async function planRoutes(
  origin: LngLat,
  dest: LngLat,
  vehicle: Vehicle,
  deps: PlannerDeps = {},
): Promise<PlannedRoute[]> {
  const getRoutes = deps.getRoutes ?? ((o, d) => getRouteAlternatives(o, d));
  const getProfile =
    deps.getProfile ?? ((route) => getElevationProfile(route.coordinates));

  const routes = await getRoutes(origin, dest);
  const planned: PlannedRoute[] = [];
  for (const geometry of routes) {
    try {
      const profile = await getProfile(geometry);
      planned.push({ geometry, profile, effort: scoreEffort(profile, vehicle) });
    } catch {
      // Skip routes whose elevation can't be resolved rather than failing the plan.
    }
  }
  return planned.sort((a, b) => a.effort.score - b.effort.score);
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm test -- planner --silent`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/lib/planner.ts src/lib/__tests__/planner.test.ts
git commit -m "feat: route planner orchestrator (ranked routes + effort)"
```

---

### Task 10: Supabase — saved_routes migration + data access

**Files:**
- Create: `supabase/migrations/0002_routes.sql`
- Create: `src/lib/routes.ts`
- Test: `src/lib/__tests__/routes.test.ts`

- [ ] **Step 1: Write the migration**

`supabase/migrations/0002_routes.sql`:
```sql
-- HillWise routes: default vehicle on profiles + saved routes.

alter table public.profiles
  add column if not exists default_vehicle text not null default 'bike';

create table if not exists public.saved_routes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  origin_label  text not null,
  origin_lng    double precision not null,
  origin_lat    double precision not null,
  dest_label    text not null,
  dest_lng      double precision not null,
  dest_lat      double precision not null,
  vehicle       text not null,
  distance_m    double precision not null,
  ascent_m      double precision not null,
  descent_m     double precision not null,
  effort_score  integer not null,
  effort_bucket text not null,
  geometry      jsonb not null,
  created_at    timestamptz not null default now()
);

alter table public.saved_routes enable row level security;

drop policy if exists "Users manage their own saved routes" on public.saved_routes;
create policy "Users manage their own saved routes"
  on public.saved_routes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists saved_routes_user_idx
  on public.saved_routes (user_id, created_at desc);
```

- [ ] **Step 2: Write the failing test**

`src/lib/__tests__/routes.test.ts`:
```ts
import { saveRoute } from '@/lib/routes';
import type { PlannedRoute } from '@/lib/types';

jest.mock('@/lib/supabase', () => {
  const insert = jest.fn().mockResolvedValue({ data: [{ id: 'r1' }], error: null });
  return { supabase: { from: jest.fn(() => ({ insert })), __insert: insert } };
});

const planned: PlannedRoute = {
  geometry: { distanceM: 800, durationS: 200, coordinates: [{ lng: 0, lat: 0 }] },
  profile: [{ distanceM: 0, elevationM: 0 }],
  effort: {
    score: 12,
    bucket: 'Easy',
    stats: { distanceM: 800, ascentM: 10, descentM: 5, maxGrade: 0.05, avgGrade: 0.03 },
  },
};

describe('saveRoute', () => {
  it('inserts a flattened row for the route', async () => {
    const { supabase } = require('@/lib/supabase');
    await saveRoute('user-1', {
      origin: { label: 'A', lng: 0, lat: 0 },
      dest: { label: 'B', lng: 1, lat: 1 },
      vehicle: 'bike',
      route: planned,
    });
    expect(supabase.from).toHaveBeenCalledWith('saved_routes');
    const row = supabase.__insert.mock.calls[0][0];
    expect(row).toMatchObject({
      user_id: 'user-1',
      vehicle: 'bike',
      effort_score: 12,
      effort_bucket: 'Easy',
      distance_m: 800,
    });
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm test -- routes --silent`
Expected: FAIL — cannot find module `@/lib/routes`.

- [ ] **Step 4: Implement `routes.ts`**

`src/lib/routes.ts`:
```ts
import { supabase } from '@/lib/supabase';
import type { GeocodeResult } from '@/lib/mapbox';
import type { PlannedRoute, Vehicle } from '@/lib/types';

export type SaveRouteInput = {
  origin: GeocodeResult;
  dest: GeocodeResult;
  vehicle: Vehicle;
  route: PlannedRoute;
};

export async function saveRoute(userId: string, input: SaveRouteInput) {
  const { origin, dest, vehicle, route } = input;
  const { stats } = route.effort;
  const row = {
    user_id: userId,
    origin_label: origin.label,
    origin_lng: origin.lng,
    origin_lat: origin.lat,
    dest_label: dest.label,
    dest_lng: dest.lng,
    dest_lat: dest.lat,
    vehicle,
    distance_m: stats.distanceM,
    ascent_m: stats.ascentM,
    descent_m: stats.descentM,
    effort_score: route.effort.score,
    effort_bucket: route.effort.bucket,
    geometry: route.geometry,
  };
  const { error } = await supabase.from('saved_routes').insert(row);
  if (error) throw new Error(error.message);
}

export async function listSavedRoutes(userId: string) {
  const { data, error } = await supabase
    .from('saved_routes')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}
```

- [ ] **Step 5: Run it to verify it passes**

Run: `npm test -- routes --silent`
Expected: PASS (1 test).

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0002_routes.sql src/lib/routes.ts src/lib/__tests__/routes.test.ts
git commit -m "feat: saved_routes migration + data access"
```

---

### Task 11: Wire Mapbox env + docs, full test + typecheck

**Files:**
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `supabase/README.md`

- [ ] **Step 1: Add the Mapbox token to `.env.example`**

Append to `.env.example`:
```
# Mapbox — Account → Tokens. Public token is safe to ship in the client bundle.
EXPO_PUBLIC_MAPBOX_TOKEN=pk.your-public-mapbox-token
```

- [ ] **Step 2: Document the routing core in `README.md`**

Under "Project structure", add a line for `lib/` routing modules, and add a
"Routing core" subsection noting: needs `EXPO_PUBLIC_MAPBOX_TOKEN`, native maps require
an EAS dev build (not Expo Go), and `npm test` runs the unit suite.

- [ ] **Step 3: Note the new migration in `supabase/README.md`**

Add `migrations/0002_routes.sql` to the migrations list with a one-line description
(`saved_routes` + `profiles.default_vehicle`).

- [ ] **Step 4: Run the whole suite + typecheck**

Run: `npm test -- --silent && npx tsc --noEmit`
Expected: all suites PASS; `tsc` exits 0.

- [ ] **Step 5: Commit**

```bash
git add .env.example README.md supabase/README.md
git commit -m "docs: mapbox token + routing-core notes"
```

---

## Self-Review

**Spec coverage:**
- Route alternatives → Task 8. Elevation sampling → Tasks 5–6. Per-vehicle effort → Task 4.
  Ranking → Tasks 4 & 9. Effort buckets/stats → Tasks 3–4. Geocoding → Task 7. Save to
  Supabase + RLS → Task 10. Mapbox token guard / placeholder pattern → Task 7
  (`isMapboxConfigured`). Units (miles/feet) → Task 2.
- **Deferred to Plan 2 (UI):** `<RouteMap>` (native + web), `<ElevationGraph>`,
  `<RouteCard>`, `<VehiclePicker>`, the Plan & route-detail screens, profile updates.
  These render the core this plan produces.
- Out of spec by design: live nav, safety scoring, metric toggle (v2).

**Placeholder scan:** No TBD/TODO; every code step has complete code; the one real Mapbox
tile reader (Task 6) is concrete and excluded from the deterministic test via dependency
injection (documented).

**Type consistency:** `LngLat`, `Vehicle`, `ElevationSample`, `RouteGeometry`,
`RouteStats`, `EffortResult`, `PlannedRoute`, `GeocodeResult` are defined in Task 2/7 and
reused verbatim. `scoreEffort(samples, vehicle)`, `computeRouteStats(samples)`,
`rankRoutes(items, vehicle, getSamples)`, `getElevationProfile(coords, opts)`,
`getRouteAlternatives(o, d, opts)`, `geocode(q, opts)`, `planRoutes(o, d, vehicle, deps)`,
`saveRoute(userId, input)` signatures are consistent across tasks.

## Next

Plan 2 — **HillWise UI** (map rendering, elevation graph, vehicle picker, Plan + detail
screens) — consumes `planRoutes` and `saveRoute` from this core. Write it after this plan
is green.
