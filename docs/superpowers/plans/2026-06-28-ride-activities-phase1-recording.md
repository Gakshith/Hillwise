# Ride Activities — Phase 1 (Recording) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record a completed ride via live GPS during follow-mode navigation and save it as a `completed_rides` activity (with photos), shown in the Activities list.

**Architecture:** A pure `ride-stats` module computes distance/duration/speed/ascent/descent from a recorded GPS track. A `use-ride-recorder` hook accumulates track points during follow-mode. On "Finish", the track is stashed in a module singleton (like `active-route`) and a summary screen computes stats, lets the rider add a title + photos, and saves a `completed_rides` row via `activities.ts`. Photos upload to a new Storage bucket reusing the `chat-images` pattern.

**Tech Stack:** Expo Router, React Native, TypeScript, `expo-location`, `expo-image-picker`, `@tanstack/react-query`, Supabase (Postgres + RLS + Storage), Jest.

## Global Constraints

- Node ≥ 22. Supabase project ref `rsjchyjyhxbpssfzobzf`. Apply SQL via Management API curl with `$SUPABASE_ACCESS_TOKEN`; regen types from the same token.
- All data access imports `import { supabase } from '@/lib/supabase';`.
- `npm run typecheck` has 2 KNOWN pre-existing `.css` errors (nav-map.web.tsx, theme.ts) — "clean" = no errors beyond those.
- Lib tests mock `@/lib/supabase` per `src/lib/__tests__/routes.test.ts`.
- Reuse, do not rebuild: `haversineMeters` (`src/lib/geo-distance.ts`), the storage upload pattern in `src/lib/messages.ts` `sendImageMessage` (fetch→blob→upload→getPublicUrl), `expo-image-picker` `launchImageLibraryAsync` (see `src/app/profile/edit.tsx`), `route-map` (`src/components/route-map.tsx`), `units` (`metersToMiles`, `metersToFeet`).
- Plain commits, no `Co-Authored-By`. Keep the full jest suite green.
- Types: `LngLat = { lng: number; lat: number }`, `Vehicle = 'bike'|'ebike'|'scooter'|'walk'` (from `@/lib/types`).

---

### Task 1: Migration 0014 — activities schema + photos bucket

**Files:**
- Create: `supabase/migrations/0014_activities.sql`
- Modify: `src/lib/database.types.ts` (regenerated)

**Interfaces:**
- Produces tables `completed_rides`, `activity_likes`, `activity_comments` and Storage bucket `activity-photos`, all RLS'd. Later phases consume these; Phase 1 uses only `completed_rides` + the bucket.

- [ ] **Step 1: Write the migration file**

Create `supabase/migrations/0014_activities.sql` with the full SQL from the spec's "Data model" section (the three `create table` blocks for `completed_rides`, `activity_likes`, `activity_comments` with their RLS policies and indexes), then append the Storage bucket + policies:

```sql
-- activity photos bucket (public read)
insert into storage.buckets (id, name, public)
values ('activity-photos', 'activity-photos', true)
on conflict (id) do nothing;

drop policy if exists "activity photos public read" on storage.objects;
create policy "activity photos public read" on storage.objects for select to public
  using (bucket_id = 'activity-photos');

drop policy if exists "activity photos owner write" on storage.objects;
create policy "activity photos owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'activity-photos' and (storage.foldername(name))[1] = auth.uid()::text);
```

Copy the three table definitions verbatim from `docs/superpowers/specs/2026-06-28-ride-activities-design.md` (sections `completed_rides`, `activity_likes`, `activity_comments`).

- [ ] **Step 2: Apply via Management API**

```bash
curl -sS -X POST \
  "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0014_activities.sql)"
```

Expected: HTTP 200, JSON `[]`, no error object.

- [ ] **Step 3: Verify schema**

```bash
curl -sS -X POST \
  "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data '{"query":"select table_name from information_schema.tables where table_name in ('"'"'completed_rides'"'"','"'"'activity_likes'"'"','"'"'activity_comments'"'"') order by table_name;"}'
```

Expected: all three returned.

- [ ] **Step 4: Regenerate types**

```bash
npx supabase gen types typescript --project-id rsjchyjyhxbpssfzobzf > src/lib/database.types.ts
```

- [ ] **Step 5: Verify**

Run: `npm run typecheck` → clean (no errors beyond the 2 css).
Run: `grep -E "completed_rides|activity_likes|activity_comments" src/lib/database.types.ts` → all present.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0014_activities.sql src/lib/database.types.ts
git commit -m "feat(db): 0014 activities — completed_rides, likes, comments, photos bucket + RLS"
```

---

### Task 2: `ride-stats.ts` — pure stats from a track

**Files:**
- Create: `src/lib/ride-stats.ts`
- Test: `src/lib/__tests__/ride-stats.test.ts`

**Interfaces:**
- Consumes: `haversineMeters` from `@/lib/geo-distance`; `LngLat` from `@/lib/types`.
- Produces:
  - `type TrackPoint = { lng: number; lat: number; alt: number | null; t: number }`
  - `type RecordedTrack = { points: TrackPoint[] }`
  - `type RideStats = { distanceM: number; durationS: number; avgSpeedMps: number; ascentM: number; descentM: number }`
  - `const ASCENT_NOISE_M = 1`
  - `function rideStats(track: RecordedTrack): RideStats`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/ride-stats.test.ts`:

```typescript
import { rideStats, type RecordedTrack } from '@/lib/ride-stats';

const track: RecordedTrack = {
  points: [
    { lng: 0, lat: 0, alt: 10, t: 0 },
    { lng: 0, lat: 0.001, alt: 15, t: 60_000 }, // ~111m N, +5m
    { lng: 0, lat: 0.002, alt: 12.5, t: 120_000 }, // ~111m N, -2.5m
  ],
};

describe('rideStats', () => {
  it('sums distance, duration, speed, ascent, descent', () => {
    const s = rideStats(track);
    expect(s.distanceM).toBeGreaterThan(200);
    expect(s.distanceM).toBeLessThan(240);
    expect(s.durationS).toBe(120);
    expect(s.avgSpeedMps).toBeCloseTo(s.distanceM / 120, 5);
    expect(s.ascentM).toBeCloseTo(5, 5);
    expect(s.descentM).toBeCloseTo(2.5, 5);
  });

  it('skips null altitudes and ignores sub-threshold noise', () => {
    const noisy: RecordedTrack = {
      points: [
        { lng: 0, lat: 0, alt: 10, t: 0 },
        { lng: 0, lat: 0.0001, alt: null, t: 10_000 }, // null alt: no ascent contribution
        { lng: 0, lat: 0.0002, alt: 10.4, t: 20_000 }, // +0.4m < 1m threshold: ignored
      ],
    };
    const s = rideStats(noisy);
    expect(s.ascentM).toBe(0);
    expect(s.descentM).toBe(0);
  });

  it('returns zeros for an empty/one-point track', () => {
    expect(rideStats({ points: [] })).toEqual({
      distanceM: 0, durationS: 0, avgSpeedMps: 0, ascentM: 0, descentM: 0,
    });
  });
});
```

- [ ] **Step 2: Run test → fails**

Run: `npx jest src/lib/__tests__/ride-stats.test.ts`
Expected: FAIL — cannot find module `@/lib/ride-stats`.

- [ ] **Step 3: Implement**

Create `src/lib/ride-stats.ts`:

```typescript
// Pure ride statistics from a recorded GPS track. No I/O.
import { haversineMeters } from '@/lib/geo-distance';

export type TrackPoint = { lng: number; lat: number; alt: number | null; t: number };
export type RecordedTrack = { points: TrackPoint[] };
export type RideStats = {
  distanceM: number;
  durationS: number;
  avgSpeedMps: number;
  ascentM: number;
  descentM: number;
};

// GPS altitude is noisy; only count elevation deltas at least this many meters.
export const ASCENT_NOISE_M = 1;

export function rideStats(track: RecordedTrack): RideStats {
  const pts = track.points;
  if (pts.length < 2) {
    return { distanceM: 0, durationS: 0, avgSpeedMps: 0, ascentM: 0, descentM: 0 };
  }

  let distanceM = 0;
  for (let i = 1; i < pts.length; i++) {
    distanceM += haversineMeters(pts[i - 1], pts[i]);
  }

  const durationS = Math.max(0, (pts[pts.length - 1].t - pts[0].t) / 1000);
  const avgSpeedMps = durationS > 0 ? distanceM / durationS : 0;

  let ascentM = 0;
  let descentM = 0;
  let lastAlt: number | null = null;
  for (const p of pts) {
    if (p.alt == null) continue;
    if (lastAlt != null) {
      const d = p.alt - lastAlt;
      if (d >= ASCENT_NOISE_M) ascentM += d;
      else if (d <= -ASCENT_NOISE_M) descentM += -d;
    }
    lastAlt = p.alt;
  }

  return { distanceM, durationS, avgSpeedMps, ascentM, descentM };
}
```

- [ ] **Step 4: Run test → passes**

Run: `npx jest src/lib/__tests__/ride-stats.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/ride-stats.ts src/lib/__tests__/ride-stats.test.ts
git commit -m "feat(activities): pure ride-stats from a recorded track"
```

---

### Task 3: `recorded-ride.ts` — track stash singleton

**Files:**
- Create: `src/lib/recorded-ride.ts`
- Test: `src/lib/__tests__/recorded-ride.test.ts`

**Interfaces:**
- Consumes: `RecordedTrack` from `@/lib/ride-stats`.
- Produces: `setRecordedRide(track, vehicle)`, `getRecordedRide(): { track: RecordedTrack; vehicle: Vehicle } | null`, `clearRecordedRide()`.

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/recorded-ride.test.ts`:

```typescript
import { clearRecordedRide, getRecordedRide, setRecordedRide } from '@/lib/recorded-ride';

describe('recorded-ride stash', () => {
  it('stores and returns the recorded track + vehicle', () => {
    setRecordedRide({ points: [{ lng: 1, lat: 2, alt: 3, t: 0 }] }, 'bike');
    expect(getRecordedRide()).toEqual({
      track: { points: [{ lng: 1, lat: 2, alt: 3, t: 0 }] },
      vehicle: 'bike',
    });
  });

  it('clears to null', () => {
    setRecordedRide({ points: [] }, 'bike');
    clearRecordedRide();
    expect(getRecordedRide()).toBeNull();
  });
});
```

- [ ] **Step 2: Run test → fails**

Run: `npx jest src/lib/__tests__/recorded-ride.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/recorded-ride.ts`:

```typescript
// Hands a finished GPS track from follow-mode to the finish/save screen.
// Module singleton, same pattern as src/lib/active-route.ts.
import type { RecordedTrack } from '@/lib/ride-stats';
import type { Vehicle } from '@/lib/types';

let current: { track: RecordedTrack; vehicle: Vehicle } | null = null;

export function setRecordedRide(track: RecordedTrack, vehicle: Vehicle): void {
  current = { track, vehicle };
}

export function getRecordedRide(): { track: RecordedTrack; vehicle: Vehicle } | null {
  return current;
}

export function clearRecordedRide(): void {
  current = null;
}
```

- [ ] **Step 4: Run test → passes**

Run: `npx jest src/lib/__tests__/recorded-ride.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/recorded-ride.ts src/lib/__tests__/recorded-ride.test.ts
git commit -m "feat(activities): recorded-ride stash singleton"
```

---

### Task 4: `activity-photos.ts` — photo upload

**Files:**
- Create: `src/lib/activity-photos.ts`
- Test: `src/lib/__tests__/activity-photos.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/lib/supabase`.
- Produces: `uploadActivityPhotos(userId: string, uris: string[]): Promise<string[]>` — uploads each to `activity-photos/${userId}/...`, returns public URLs in order.

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activity-photos.test.ts`:

```typescript
const upload = jest.fn().mockResolvedValue({ error: null });
const getPublicUrl = jest.fn((p: string) => ({ data: { publicUrl: `https://cdn/${p}` } }));
jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: jest.fn(() => ({ upload, getPublicUrl })) } },
}));

// fetch(uri) -> blob
global.fetch = jest.fn().mockResolvedValue({ blob: async () => ({ type: 'image/jpeg' }) }) as unknown as typeof fetch;

import { uploadActivityPhotos } from '@/lib/activity-photos';

describe('uploadActivityPhotos', () => {
  it('uploads each uri under the user folder and returns public urls', async () => {
    const urls = await uploadActivityPhotos('u1', ['file://a.jpg', 'file://b.jpg']);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[0][0]).toMatch(/^u1\//);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/^https:\/\/cdn\/u1\//);
  });

  it('returns [] for no uris', async () => {
    expect(await uploadActivityPhotos('u1', [])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test → fails**

Run: `npx jest src/lib/__tests__/activity-photos.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/activity-photos.ts`:

```typescript
// Upload activity photos to the activity-photos bucket. Mirrors the upload
// pattern in src/lib/messages.ts (fetch -> blob -> upload -> getPublicUrl).
import { supabase } from '@/lib/supabase';

export async function uploadActivityPhotos(userId: string, uris: string[]): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < uris.length; i++) {
    const res = await fetch(uris[i]);
    const blob = await res.blob();
    const path = `${userId}/${Date.now()}-${i}.jpg`;
    const { error } = await supabase.storage
      .from('activity-photos')
      .upload(path, blob, { contentType: (blob as Blob).type || 'image/jpeg' });
    if (error) throw error;
    const { data } = supabase.storage.from('activity-photos').getPublicUrl(path);
    urls.push(data.publicUrl);
  }
  return urls;
}
```

- [ ] **Step 4: Run test → passes**

Run: `npx jest src/lib/__tests__/activity-photos.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/activity-photos.ts src/lib/__tests__/activity-photos.test.ts
git commit -m "feat(activities): activity photo upload"
```

---

### Task 5: `activities.ts` — create/list/get completed rides

**Files:**
- Create: `src/lib/activities.ts`
- Test: `src/lib/__tests__/activities.test.ts`

**Interfaces:**
- Consumes: `supabase`; `uploadActivityPhotos` (Task 4); `RecordedTrack`/`RideStats` (Task 2); `Vehicle`.
- Produces:
  - `type CompletedRide = Database['public']['Tables']['completed_rides']['Row']`
  - `type CreateRideInput = { userId: string; title: string; vehicle: Vehicle; startedAt: string; endedAt: string; track: RecordedTrack; stats: RideStats; photoUris: string[]; isPublic: boolean }`
  - `createCompletedRide(input: CreateRideInput): Promise<string>` (returns new id)
  - `listMyActivities(userId: string): Promise<CompletedRide[]>`
  - `getActivity(id: string): Promise<CompletedRide | null>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activities.test.ts`:

```typescript
jest.mock('@/lib/activity-photos', () => ({
  uploadActivityPhotos: jest.fn().mockResolvedValue(['https://cdn/p0.jpg']),
}));

const single = jest.fn().mockResolvedValue({ data: { id: 'act1' }, error: null });
const insertSelect = jest.fn(() => ({ single }));
const insert = jest.fn(() => ({ select: insertSelect }));
const order = jest.fn().mockResolvedValue({ data: [{ id: 'act1' }], error: null });
const listEq = jest.fn(() => ({ order }));
const getSingle = jest.fn().mockResolvedValue({ data: { id: 'act1' }, error: null });
const getEq = jest.fn(() => ({ maybeSingle: getSingle }));
const select = jest.fn(() => ({ eq: jest.fn((col, val) => (col === 'user_id' ? { order } : { maybeSingle: getSingle })) }));
const from = jest.fn(() => ({ insert, select }));
jest.mock('@/lib/supabase', () => ({ supabase: { from } }));

import { createCompletedRide } from '@/lib/activities';

const baseInput = {
  userId: 'u1', title: 'Morning ride', vehicle: 'bike' as const,
  startedAt: '2026-06-28T08:00:00Z', endedAt: '2026-06-28T09:00:00Z',
  track: { points: [{ lng: 0, lat: 0, alt: 1, t: 0 }] },
  stats: { distanceM: 1000, durationS: 3600, avgSpeedMps: 0.28, ascentM: 50, descentM: 40 },
  photoUris: ['file://a.jpg'], isPublic: true,
};

describe('createCompletedRide', () => {
  it('uploads photos then inserts a flattened row and returns the id', async () => {
    const { uploadActivityPhotos } = require('@/lib/activity-photos');
    const id = await createCompletedRide(baseInput);
    expect(uploadActivityPhotos).toHaveBeenCalledWith('u1', ['file://a.jpg']);
    expect(from).toHaveBeenCalledWith('completed_rides');
    const row = insert.mock.calls[0][0];
    expect(row).toMatchObject({
      user_id: 'u1', title: 'Morning ride', vehicle: 'bike',
      distance_m: 1000, duration_s: 3600, ascent_m: 50, descent_m: 40,
      avg_speed_mps: 0.28, is_public: true, photos: ['https://cdn/p0.jpg'],
    });
    expect(row.geometry).toEqual({ coordinates: [{ lng: 0, lat: 0 }] });
    expect(id).toBe('act1');
  });
});
```

- [ ] **Step 2: Run test → fails**

Run: `npx jest src/lib/__tests__/activities.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/activities.ts`:

```typescript
// Completed-ride (activity) data access.
import { uploadActivityPhotos } from '@/lib/activity-photos';
import type { Database } from '@/lib/database.types';
import type { RecordedTrack, RideStats } from '@/lib/ride-stats';
import { supabase } from '@/lib/supabase';
import type { Vehicle } from '@/lib/types';

export type CompletedRide = Database['public']['Tables']['completed_rides']['Row'];

export type CreateRideInput = {
  userId: string;
  title: string;
  vehicle: Vehicle;
  startedAt: string;
  endedAt: string;
  track: RecordedTrack;
  stats: RideStats;
  photoUris: string[];
  isPublic: boolean;
};

export async function createCompletedRide(input: CreateRideInput): Promise<string> {
  const photos = await uploadActivityPhotos(input.userId, input.photoUris);
  const row = {
    user_id: input.userId,
    title: input.title,
    vehicle: input.vehicle,
    started_at: input.startedAt,
    ended_at: input.endedAt,
    duration_s: Math.round(input.stats.durationS),
    distance_m: input.stats.distanceM,
    ascent_m: input.stats.ascentM,
    descent_m: input.stats.descentM,
    avg_speed_mps: input.stats.avgSpeedMps,
    geometry: { coordinates: input.track.points.map((p) => ({ lng: p.lng, lat: p.lat })) },
    photos,
    is_public: input.isPublic,
  };
  const { data, error } = await supabase.from('completed_rides').insert(row).select('id').single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function listMyActivities(userId: string): Promise<CompletedRide[]> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CompletedRide[];
}

export async function getActivity(id: string): Promise<CompletedRide | null> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as CompletedRide) ?? null;
}
```

- [ ] **Step 4: Run test → passes**

Run: `npx jest src/lib/__tests__/activities.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/activities.ts src/lib/__tests__/activities.test.ts
git commit -m "feat(activities): create/list/get completed rides"
```

---

### Task 6: `use-ride-recorder.ts` — accumulate GPS track

**Files:**
- Create: `src/hooks/use-ride-recorder.ts`
- Test: `src/hooks/__tests__/use-ride-recorder.test.ts`

**Interfaces:**
- Consumes: `expo-location`; `TrackPoint`/`RecordedTrack` from `@/lib/ride-stats`; `LngLat`.
- Produces: `useRideRecorder(): { points: TrackPoint[]; position: LngLat | null; stop: () => RecordedTrack }` — starts a watch on mount, appends each fix as a `TrackPoint`, `stop()` returns the accumulated track. `position` is the latest fix (for the map).

- [ ] **Step 1: Write the failing test**

Create `src/hooks/__tests__/use-ride-recorder.test.ts`. Mock `expo-location` so we can drive fixes:

```typescript
import { act, renderHook } from '@testing-library/react-native';

let emit: ((loc: { coords: { longitude: number; latitude: number; altitude: number | null } }) => void) | undefined;
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  watchPositionAsync: jest.fn(async (_opts, cb) => {
    emit = cb;
    return { remove: jest.fn() };
  }),
}));

import { useRideRecorder } from '@/hooks/use-ride-recorder';

describe('useRideRecorder', () => {
  it('accumulates fixes into track points and stop() returns them', async () => {
    const { result } = renderHook(() => useRideRecorder());
    // allow the async watch setup to run
    await act(async () => {});
    await act(async () => {
      emit?.({ coords: { longitude: 1, latitude: 2, altitude: 10 } });
      emit?.({ coords: { longitude: 1.001, latitude: 2.001, altitude: 12 } });
    });
    expect(result.current.position).toEqual({ lng: 1.001, lat: 2.001 });
    const track = result.current.stop();
    expect(track.points).toHaveLength(2);
    expect(track.points[0]).toMatchObject({ lng: 1, lat: 2, alt: 10 });
    expect(typeof track.points[0].t).toBe('number');
  });
});
```

- [ ] **Step 2: Run test → fails**

Run: `npx jest src/hooks/__tests__/use-ride-recorder.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/hooks/use-ride-recorder.ts`:

```typescript
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import type { RecordedTrack, TrackPoint } from '@/lib/ride-stats';
import type { LngLat } from '@/lib/types';

export function useRideRecorder(): {
  points: TrackPoint[];
  position: LngLat | null;
  stop: () => RecordedTrack;
} {
  const pointsRef = useRef<TrackPoint[]>([]);
  const [position, setPosition] = useState<LngLat | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (loc) => {
          const p: TrackPoint = {
            lng: loc.coords.longitude,
            lat: loc.coords.latitude,
            alt: loc.coords.altitude ?? null,
            t: Date.now(),
          };
          pointsRef.current = [...pointsRef.current, p];
          setPosition({ lng: p.lng, lat: p.lat });
        },
      );
    })();
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  return {
    points: pointsRef.current,
    position,
    stop: () => ({ points: pointsRef.current }),
  };
}
```

- [ ] **Step 4: Run test → passes**

Run: `npx jest src/hooks/__tests__/use-ride-recorder.test.ts`
Expected: PASS. (If `@testing-library/react-native`'s `renderHook` is unavailable, the suite will error on import — in that case confirm it is exported; it ships with the installed version used by other component tests.)

- [ ] **Step 5: Commit**

```bash
git add src/hooks/use-ride-recorder.ts src/hooks/__tests__/use-ride-recorder.test.ts
git commit -m "feat(activities): useRideRecorder GPS track accumulation"
```

---

### Task 7: Wire recording + Finish into `navigate.tsx`

**Files:**
- Modify: `src/app/navigate.tsx`

**Interfaces:**
- Consumes: `useRideRecorder` (Task 6); `setRecordedRide` (Task 3); `getActiveRoute` (existing, for the route line + vehicle).

- [ ] **Step 1: Swap the position source to the recorder**

In `src/app/navigate.tsx`, replace the `useWatchLocation` import and usage with the recorder. Change the import line:

```typescript
import { useRideRecorder } from '@/hooks/use-ride-recorder';
```

(remove the `import { useWatchLocation } from '@/hooks/use-watch-location';` line). Inside the component, replace `const position = useWatchLocation();` with:

```typescript
  const recorder = useRideRecorder();
  const position = recorder.position;
```

- [ ] **Step 2: Replace the Stop button with Finish/Discard**

Add the import:

```typescript
import { Alert, Platform } from 'react-native';
import { setRecordedRide } from '@/lib/recorded-ride';
```

(merge `Alert`/`Platform` into the existing `react-native` import rather than duplicating). Replace the existing `<Button label="Stop" ... onPress={() => router.back()} />` with:

```tsx
        <Button
          label="Finish"
          variant="secondary"
          onPress={() => {
            const finish = () => {
              setRecordedRide(recorder.stop(), route.vehicle ?? 'bike');
              router.replace('/activity/finish');
            };
            if (Platform.OS === 'web') {
              if (window.confirm('Finish ride and save it as an activity?')) finish();
            } else {
              Alert.alert('Finish ride?', 'Save this ride as an activity?', [
                { text: 'Keep riding', style: 'cancel' },
                { text: 'Finish', onPress: finish },
              ]);
            }
          }}
        />
```

Note: `route` here is the active `PlannedRoute` from `getActiveRoute()`; it does not carry a `vehicle` field, so `route.vehicle ?? 'bike'` will not typecheck. Instead read the vehicle from the active route stash if present, else default `'bike'`. Use:

```tsx
              setRecordedRide(recorder.stop(), 'bike');
```

(Phase 1 records vehicle as `'bike'`; a vehicle selector on the finish screen is a Phase 2/3 refinement — keep it simple here.)

- [ ] **Step 3: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 4: Commit**

```bash
git add src/app/navigate.tsx
git commit -m "feat(activities): record GPS in follow-mode; Finish stashes the track"
```

---

### Task 8: Finish/save screen

**Files:**
- Create: `src/app/activity/finish.tsx`

**Interfaces:**
- Consumes: `getRecordedRide`/`clearRecordedRide` (Task 3); `rideStats` (Task 2); `createCompletedRide` (Task 5); `route-map` (existing); `expo-image-picker`; `useAuth`, `Screen`, `Button`, `units`.

- [ ] **Step 1: Write the screen**

Create `src/app/activity/finish.tsx`:

```tsx
// Ride finished: review computed stats, name it, add photos, save as an activity.
import { useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createCompletedRide } from '@/lib/activities';
import { useAuth } from '@/lib/auth';
import { clearRecordedRide, getRecordedRide } from '@/lib/recorded-ride';
import { rideStats } from '@/lib/ride-stats';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function FinishActivity() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const recorded = getRecordedRide();
  const [title, setTitle] = useState('Bike ride');
  const [photoUris, setPhotoUris] = useState<string[]>([]);

  const stats = useMemo(() => (recorded ? rideStats(recorded.track) : null), [recorded]);

  const save = useMutation({
    mutationFn: async () => {
      if (!userId || !recorded || !stats) throw new Error('Nothing to save');
      const now = Date.now();
      const startedAt = new Date(now - stats.durationS * 1000).toISOString();
      return createCompletedRide({
        userId,
        title: title.trim() || 'Bike ride',
        vehicle: recorded.vehicle,
        startedAt,
        endedAt: new Date(now).toISOString(),
        track: recorded.track,
        stats,
        photoUris,
        isPublic: true,
      });
    },
    onSuccess: (id) => {
      clearRecordedRide();
      router.replace(`/activity/${id}`);
    },
  });

  if (!recorded || !stats) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>No ride to save.</Text>
        <Button label="Back" variant="secondary" onPress={() => router.replace('/(tabs)')} />
      </Screen>
    );
  }

  const coords = recorded.track.points.map((p) => ({ lng: p.lng, lat: p.lat }));

  const addPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 0.7 });
    if (!res.canceled) setPhotoUris((prev) => [...prev, ...res.assets.map((a) => a.uri)]);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.heading, { color: colors.text }]}>Save your ride</Text>

        {coords.length > 1 && <RouteMap coordinates={coords} profile={[]} />}

        <View style={styles.stats}>
          <Stat label="Distance" value={`${metersToMiles(stats.distanceM).toFixed(1)} mi`} colors={colors} />
          <Stat label="Time" value={`${Math.round(stats.durationS / 60)} min`} colors={colors} />
          <Stat label="Ascent" value={`${Math.round(metersToFeet(stats.ascentM))} ft`} colors={colors} />
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Name your ride"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />

        <Button label={`Add photos${photoUris.length ? ` (${photoUris.length})` : ''}`} variant="secondary" onPress={addPhotos} />
        {photoUris.length > 0 && (
          <ScrollView horizontal style={styles.thumbs}>
            {photoUris.map((u) => (
              <Image key={u} source={{ uri: u }} style={styles.thumb} />
            ))}
          </ScrollView>
        )}

        <Button label={save.isPending ? 'Saving…' : 'Save activity'} onPress={() => save.mutate()} />
        <Button
          label="Discard"
          variant="secondary"
          onPress={() => {
            clearRecordedRide();
            router.replace('/(tabs)');
          }}
        />
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  heading: { fontSize: 24, fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: Spacing.two },
  thumbs: { flexDirection: 'row' },
  thumb: { width: 80, height: 80, borderRadius: 8, marginRight: Spacing.two },
});
```

- [ ] **Step 2: Verify compile**

Run: `npm run typecheck` → clean. (Confirm `route-map` accepts `coordinates` + `profile`, `Button` accepts `label`/`onPress`/`variant`, matching existing usage in `src/app/route/[id]/index.tsx`.)

- [ ] **Step 3: Commit**

```bash
git add src/app/activity/finish.tsx
git commit -m "feat(activities): finish/save screen — stats, title, photos"
```

---

### Task 9: Minimal activity detail screen

**Files:**
- Create: `src/app/activity/[id].tsx`

**Interfaces:**
- Consumes: `getActivity` (Task 5); `route-map`; `units`; `Screen`.

- [ ] **Step 1: Write the screen**

Create `src/app/activity/[id].tsx`:

```tsx
// Activity detail (Phase 1: map + stats + photos). Cards/comments land in later phases.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { metersToFeet, metersToMiles } from '@/lib/units';
import type { LngLat } from '@/lib/types';

export default function ActivityDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: ride, isLoading } = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivity(id),
    enabled: !!id,
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  const coords = ((ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates) ?? [];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
        {coords.length > 1 && <RouteMap coordinates={coords} profile={[]} />}
        <View style={styles.stats}>
          <Stat label="Distance" value={`${metersToMiles(ride.distance_m).toFixed(1)} mi`} colors={colors} />
          <Stat label="Time" value={`${Math.round(ride.duration_s / 60)} min`} colors={colors} />
          <Stat label="Ascent" value={`${Math.round(metersToFeet(ride.ascent_m))} ft`} colors={colors} />
          <Stat label="Descent" value={`${Math.round(metersToFeet(ride.descent_m))} ft`} colors={colors} />
        </View>
        {ride.photos.map((u) => (
          <Image key={u} source={{ uri: u }} style={styles.photo} />
        ))}
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  title: { fontSize: 22, fontWeight: '700' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', gap: Spacing.two },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  photo: { width: '100%', height: 220, borderRadius: 12 },
});
```

- [ ] **Step 2: Register both activity screens under the auth guard**

In `src/app/_layout.tsx`, inside the `<Stack.Protected guard={!!session}>` block (next to the other screens), add:

```tsx
        <Stack.Screen name="activity/finish" options={{ headerShown: true, title: 'Save ride' }} />
        <Stack.Screen name="activity/[id]" options={{ headerShown: true, title: 'Activity' }} />
```

- [ ] **Step 3: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 4: Commit**

```bash
git add src/app/activity/'[id]'.tsx src/app/_layout.tsx
git commit -m "feat(activities): activity detail screen + route registration"
```

---

### Task 10: Activities list shows saved rides

**Files:**
- Modify: `src/app/completed-activities.tsx`

**Interfaces:**
- Consumes: `listMyActivities` (Task 5); `useAuth`; `units`; `Link`.

- [ ] **Step 1: Replace the empty placeholder with a real list**

Rewrite `src/app/completed-activities.tsx`:

```tsx
// Completed activities — the rider's finished rides.
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listMyActivities } from '@/lib/activities';
import { useAuth } from '@/lib/auth';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function CompletedActivities() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: rides, isLoading } = useQuery({
    queryKey: ['my-activities', userId],
    queryFn: () => listMyActivities(userId as string),
    enabled: !!userId,
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Completed activities</Text>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!rides || rides.length === 0) && (
        <View style={styles.empty}>
          <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
          <Text style={[styles.title, { color: colors.text }]}>No activities yet</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Finish a ride in follow mode and it will show up here.
          </Text>
        </View>
      )}

      <View style={styles.list}>
        {rides?.map((r) => (
          <Link key={r.id} href={`/activity/${r.id}`} asChild>
            <Pressable style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{r.title}</Text>
              <Text style={{ color: colors.textSecondary }}>
                {metersToMiles(r.distance_m).toFixed(1)} mi · {Math.round(r.duration_s / 60)} min ·{' '}
                {Math.round(metersToFeet(r.ascent_m))} ft climb
              </Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  title: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.two, marginTop: Spacing.three },
  card: { borderRadius: 14, padding: Spacing.three, gap: 4 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 3: Commit**

```bash
git add src/app/completed-activities.tsx
git commit -m "feat(activities): Activities list shows saved rides"
```

---

### Task 11: Phase 1 verification

- [ ] **Step 1:** `npm run typecheck` → 0 errors beyond the 2 known `.css`.
- [ ] **Step 2:** `npx jest` → all pass (record the new total; Phase 1 adds 5 lib/hook test files).
- [ ] **Step 3:** `npm run export:web` → builds.
- [ ] **Step 4:** Manual smoke (preview, logged in): plan a route → Start → follow mode → Finish → confirm → finish screen shows distance/time + map → set title → Save → lands on activity detail → appears in Completed activities. (Web altitude may show 0 ascent — expected per spec.)

---

## Self-Review

- **Spec coverage (Phase 1):** migration 0014 (all 3 tables + bucket) → T1. ride-stats incl. noise threshold + null skip → T2. recorded-ride stash → T3. photo upload → T4. activities data access → T5. useRideRecorder accumulation → T6. navigate wiring + Finish → T7. finish/save screen → T8. activity detail + route registration → T9. Activities list → T10. Verification → T11. (Likes/comments tables created in T1 but used in Phase 3 — intentional.)
- **Type consistency:** `TrackPoint`/`RecordedTrack`/`RideStats` defined in T2, consumed identically in T3/T5/T6/T8. `CreateRideInput` field names match the T5 insert row. `getRecordedRide()` shape `{ track, vehicle }` consistent T3↔T8. `createCompletedRide` returns id (string) used in T8 `router.replace`.
- **Placeholders:** none — every code step is complete. T7 explicitly resolves the `vehicle` ambiguity (record `'bike'` in Phase 1).
- **Auth-guard regression guard:** T9 registers `activity/finish` and `activity/[id]` under `Stack.Protected` (the same trap the route-social restructure hit).
