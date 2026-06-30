# Live Peloton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real-time group-ride view — every active member's live position on one shared map, with gap distances, drop alerts (No-Drop + regroup), and a shareable spectator web link.

**Architecture:** Supabase Realtime **broadcast** channel `peloton:<rideId>` carries the live position firehose; a bounded **snapshot table** (one latest-position row per rider) backs late-join, spectator, and reconnect. All gap/drop/regroup math is **pure client logic** (`peloton-core.ts`) — no server compute. Foreground location only (screen-on); background GPS is a later project.

**Tech Stack:** Expo Router + TypeScript, Supabase (Postgres + Realtime), `expo-location`, mapbox-gl (web overlay), jest.

## Global Constraints

- Node ≥ 22. Code lives only in `Git/Hillwise/`.
- Migrations applied to live project `rsjchyjyhxbpssfzobzf` via Supabase Management API `curl` + `$SUPABASE_ACCESS_TOKEN` (MCP runs unauthed here), or the supabase MCP `apply_migration`. Do NOT rely on a local Supabase CLI. Regen types the same way.
- `__ANON_KEY__` / secrets never committed (per existing migration convention).
- Pure logic goes in dependency-free `*-core.ts` (jest-testable without mocks); data-access tests mock `@/lib/supabase`. Importing `lib/supabase` in a pure test breaks the runner.
- Never `git commit`/merge on a red `tsc`. Gate `npm run typecheck` AND `npm test` before every commit.
- After adding a new route file, run `expo start` once to regenerate `.expo/types/router.d.ts` if tsc complains about the new path.
- Interactive GL map + native realtime can't be verified in the headless preview — verify web in a real browser (two sessions for multi-rider); native needs an EAS dev build (documented, web-hidden like Explore/Planner).
- Thresholds are named constants with `// ponytail:` notes (real-world calibration knobs).
- Test command: `npm test`. Type check: `npm run typecheck`.

---

## File Structure

- `supabase/migrations/0023_live_peloton.sql` — tables, RLS, spectator-token RPC (Task 1).
- `src/lib/peloton-core.ts` + `src/lib/__tests__/peloton-core.test.ts` — pure gap/drop/regroup/staleness (Task 2).
- `src/lib/peloton-channel.ts` + `src/lib/__tests__/peloton-channel.test.ts` — Realtime wrapper + snapshot upsert/read (Task 3).
- `src/hooks/use-peloton.ts` + `src/hooks/__tests__/use-peloton.test.ts` — session orchestration (Task 4).
- `src/app/ride/[id]/live.tsx` — live map screen (Task 5: dots; Task 6: gaps; Task 7: drops/regroup). NOTE: moving `[id].tsx` → `[id]/index.tsx` to add the nested `live` route (Task 5 step 1).
- `src/app/watch/[token].tsx` — spectator web view (Task 8).
- Types regenerated into `src/lib/database.types.ts` (or existing types path) after Task 1.

---

## Task 1: Migration `0023` — tables, RLS, spectator RPC

**Files:**
- Create: `supabase/migrations/0023_live_peloton.sql`
- Regen: types file (same path the project already regenerates, e.g. `src/lib/database.types.ts`)

**Interfaces:**
- Produces tables `live_ride_sessions`, `live_ride_members`; RPC `peloton_spectator_view(p_token uuid)` returning live member rows; helper `is_active_ride_member(p_ride uuid, p_uid uuid)`.

- [ ] **Step 1: Write the migration SQL**

```sql
-- 0023: Live Peloton — real-time group-ride positions.
-- Broadcast channel carries the firehose; these tables hold the latest-position
-- snapshot (one row per rider) for late-join + spectator + reconnect. No history.

create table if not exists public.live_ride_sessions (
  ride_id          uuid primary key references public.rides(id) on delete cascade,
  started_by       uuid not null references auth.users(id),
  started_at       timestamptz not null default now(),
  ended_at         timestamptz,
  spectator_token  uuid not null default gen_random_uuid(),
  no_drop          boolean not null default false,
  regroup_lng      double precision,
  regroup_lat      double precision
);

create table if not exists public.live_ride_members (
  ride_id     uuid not null references public.rides(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  lng         double precision not null,
  lat         double precision not null,
  speed_mps   real,
  heading     real,
  is_live     boolean not null default true,
  updated_at  timestamptz not null default now(),
  primary key (ride_id, user_id)
);

-- Active membership helper (going/host on the ride).
create or replace function public.is_active_ride_member(p_ride uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.ride_members m
    where m.ride_id = p_ride and m.user_id = p_uid and m.status = 'going'
  ) or exists (
    select 1 from public.rides r where r.id = p_ride and r.host_id = p_uid
  );
$$;

alter table public.live_ride_sessions enable row level security;
alter table public.live_ride_members  enable row level security;

-- Sessions: members read; initiator/host write.
create policy lrs_select on public.live_ride_sessions for select
  using (public.is_active_ride_member(ride_id, auth.uid()));
create policy lrs_insert on public.live_ride_sessions for insert to authenticated
  with check (public.is_active_ride_member(ride_id, auth.uid()));
create policy lrs_update on public.live_ride_sessions for update to authenticated
  using (public.is_active_ride_member(ride_id, auth.uid()))
  with check (public.is_active_ride_member(ride_id, auth.uid()));

-- Members: ride members read; a user writes only their own row.
create policy lrm_select on public.live_ride_members for select
  using (public.is_active_ride_member(ride_id, auth.uid()));
create policy lrm_upsert_ins on public.live_ride_members for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_ride_member(ride_id, auth.uid()));
create policy lrm_upsert_upd on public.live_ride_members for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Spectator read: token-gated, no auth required. Security definer bypasses RLS
-- but only exposes rows for the ride matching a live (not-ended) token.
create or replace function public.peloton_spectator_view(p_token uuid)
returns table (ride_id uuid, user_id uuid, lng double precision, lat double precision,
               speed_mps real, heading real, is_live boolean, updated_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select m.ride_id, m.user_id, m.lng, m.lat, m.speed_mps, m.heading, m.is_live, m.updated_at
  from public.live_ride_members m
  join public.live_ride_sessions s on s.ride_id = m.ride_id
  where s.spectator_token = p_token and s.ended_at is null;
$$;
grant execute on function public.peloton_spectator_view(uuid) to anon, authenticated;
```

- [ ] **Step 2: Apply the migration to the live project**

Apply via the supabase MCP `apply_migration` (name `0023_live_peloton`, the SQL above), OR Management API:
```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0023_live_peloton.sql)"
```
Expected: JSON success (no `"error"` key).

- [ ] **Step 3: Verify tables + RPC exist**

```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data '{"query":"select to_regclass('"'"'public.live_ride_members'"'"') is not null as t, to_regclass('"'"'public.live_ride_sessions'"'"') is not null as s;"}'
```
Expected: `[{"t":true,"s":true}]`.

- [ ] **Step 4: Regenerate TypeScript types**

Regen types via the same Management API typescript endpoint the project already uses, writing to the existing types file. Then:
Run: `npm run typecheck`
Expected: PASS (new tables present in the types; no errors).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0023_live_peloton.sql src/lib/database.types.ts
git commit -m "feat(peloton): migration 0023 live ride sessions + members + spectator RPC"
```

---

## Task 2: `peloton-core.ts` — pure gap/drop/regroup/staleness

**Files:**
- Create: `src/lib/peloton-core.ts`
- Test: `src/lib/__tests__/peloton-core.test.ts`

**Interfaces:**
- Consumes: nothing (pure).
- Produces:
  - `type LivePos = { userId: string; lng: number; lat: number; updatedAt: number }`
  - `type RiderGap = { userId: string; alongM: number; gapM: number }`
  - `type RiderStatus = 'live' | 'stale' | 'gone'`
  - `projectOntoRoute(lng: number, lat: number, coords: [number, number][]): { alongM: number; offRouteM: number }`
  - `computeGaps(riders: LivePos[], coords: [number, number][] | null): RiderGap[]`
  - `detectDrops(gaps: RiderGap[], prevDropped: string[]): { dropped: string[]; events: { userId: string; gapM: number }[] }`
  - `suggestRegroup(riders: LivePos[], coords: [number, number][] | null): { lng: number; lat: number } | null`
  - `staleness(updatedAt: number, now: number): RiderStatus`
  - constants: `DROP_ON_M = 500`, `DROP_CLEAR_M = 350`, `STALE_MS = 10_000`, `GONE_MS = 60_000`

- [ ] **Step 1: Write the failing tests**

```typescript
import {
  projectOntoRoute, computeGaps, detectDrops, suggestRegroup, staleness,
  type LivePos,
} from '@/lib/peloton-core';

// Route running due north along lng=0 from lat 0 to 0.02 (~2.2 km).
const route: [number, number][] = [[0, 0], [0, 0.01], [0, 0.02]];

test('projectOntoRoute returns along-route distance for an on-route point', () => {
  const { alongM, offRouteM } = projectOntoRoute(0, 0.01, route);
  expect(alongM).toBeGreaterThan(1000); // ~1.1 km in
  expect(alongM).toBeLessThan(1200);
  expect(offRouteM).toBeLessThan(5);
});

test('computeGaps measures each rider behind the front rider, along route', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.01, updatedAt: 0 },
  ];
  const gaps = computeGaps(riders, route);
  const back = gaps.find((g) => g.userId === 'back')!;
  expect(back.gapM).toBeGreaterThan(1000); // ~1.1 km behind
  expect(gaps.find((g) => g.userId === 'front')!.gapM).toBe(0);
});

test('computeGaps falls back to crow distance when route is null', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.0, updatedAt: 0 },
  ];
  const back = computeGaps(riders, null).find((g) => g.userId === 'back')!;
  expect(back.gapM).toBeGreaterThan(2000); // ~2.2 km crow
});

test('detectDrops uses hysteresis: drops at 500m, clears at 350m', () => {
  const at520 = [{ userId: 'x', alongM: 0, gapM: 520 }];
  const first = detectDrops(at520, []);
  expect(first.dropped).toEqual(['x']);
  expect(first.events).toEqual([{ userId: 'x', gapM: 520 }]);
  // Still dropped at 400m (above clear threshold), no new event.
  const at400 = [{ userId: 'x', alongM: 0, gapM: 400 }];
  const second = detectDrops(at400, ['x']);
  expect(second.dropped).toEqual(['x']);
  expect(second.events).toEqual([]);
  // Cleared below 350m.
  const at300 = [{ userId: 'x', alongM: 0, gapM: 300 }];
  expect(detectDrops(at300, ['x']).dropped).toEqual([]);
});

test('suggestRegroup returns the front rider position', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.0, updatedAt: 0 },
  ];
  expect(suggestRegroup(riders, route)).toEqual({ lng: 0, lat: 0.02 });
});

test('staleness thresholds', () => {
  expect(staleness(1000, 1000)).toBe('live');
  expect(staleness(0, 20_000)).toBe('stale');
  expect(staleness(0, 70_000)).toBe('gone');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- peloton-core`
Expected: FAIL (`Cannot find module '@/lib/peloton-core'`).

- [ ] **Step 3: Implement `peloton-core.ts`**

```typescript
// Pure peloton math: along-route projection, gaps, drop hysteresis, staleness.
// No external deps so jest can test it without mocking the supabase client.

export type LivePos = { userId: string; lng: number; lat: number; updatedAt: number };
export type RiderGap = { userId: string; alongM: number; gapM: number };
export type RiderStatus = 'live' | 'stale' | 'gone';

// ponytail: tuned for road cycling + GPS jitter; widen for trail/urban canyons.
export const DROP_ON_M = 500;
export const DROP_CLEAR_M = 350;
export const STALE_MS = 10_000;
export const GONE_MS = 60_000;

const R = 6_371_000; // earth radius m
function haversine(aLng: number, aLat: number, bLng: number, bLat: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Project a point onto the polyline; return cumulative distance to the nearest
// point and the perpendicular offset. Uses an equirectangular local approximation
// per segment — fine at ride scale.
export function projectOntoRoute(
  lng: number, lat: number, coords: [number, number][],
): { alongM: number; offRouteM: number } {
  let cum = 0, bestAlong = 0, bestOff = Infinity;
  const mPerDegLat = 111_320;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const mPerDegLng = mPerDegLat * Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    const ax = (x1 - x0) * mPerDegLng, ay = (y1 - y0) * mPerDegLat;
    const px = (lng - x0) * mPerDegLng, py = (lat - y0) * mPerDegLat;
    const len2 = ax * ax + ay * ay || 1;
    const t = Math.max(0, Math.min(1, (px * ax + py * ay) / len2));
    const offx = px - t * ax, offy = py - t * ay;
    const off = Math.hypot(offx, offy);
    const segLen = Math.hypot(ax, ay);
    if (off < bestOff) { bestOff = off; bestAlong = cum + t * segLen; }
    cum += segLen;
  }
  return { alongM: bestAlong, offRouteM: bestOff };
}

export function computeGaps(
  riders: LivePos[], coords: [number, number][] | null,
): RiderGap[] {
  if (riders.length === 0) return [];
  if (coords && coords.length >= 2) {
    const withAlong = riders.map((r) => ({
      userId: r.userId, alongM: projectOntoRoute(r.lng, r.lat, coords).alongM,
    }));
    const frontAlong = Math.max(...withAlong.map((r) => r.alongM));
    return withAlong.map((r) => ({ ...r, gapM: frontAlong - r.alongM }));
  }
  // No route: pick the rider whose crow-distance sum to others is smallest as
  // "front" is overkill — use the north-most as a stable proxy, gap = crow dist.
  const front = riders.reduce((a, b) => (b.lat > a.lat ? b : a));
  return riders.map((r) => ({
    userId: r.userId, alongM: 0,
    gapM: haversine(front.lng, front.lat, r.lng, r.lat),
  }));
}

export function detectDrops(
  gaps: RiderGap[], prevDropped: string[],
): { dropped: string[]; events: { userId: string; gapM: number }[] } {
  const prev = new Set(prevDropped);
  const dropped: string[] = [];
  const events: { userId: string; gapM: number }[] = [];
  for (const g of gaps) {
    const wasDropped = prev.has(g.userId);
    const isDropped = wasDropped ? g.gapM > DROP_CLEAR_M : g.gapM > DROP_ON_M;
    if (isDropped) dropped.push(g.userId);
    if (isDropped && !wasDropped) events.push({ userId: g.userId, gapM: g.gapM });
  }
  return { dropped, events };
}

export function suggestRegroup(
  riders: LivePos[], coords: [number, number][] | null,
): { lng: number; lat: number } | null {
  if (riders.length === 0) return null;
  if (coords && coords.length >= 2) {
    const front = riders.reduce((a, b) =>
      projectOntoRoute(b.lng, b.lat, coords).alongM >
      projectOntoRoute(a.lng, a.lat, coords).alongM ? b : a);
    return { lng: front.lng, lat: front.lat };
  }
  const front = riders.reduce((a, b) => (b.lat > a.lat ? b : a));
  return { lng: front.lng, lat: front.lat };
}

export function staleness(updatedAt: number, now: number): RiderStatus {
  const age = now - updatedAt;
  if (age > GONE_MS) return 'gone';
  if (age > STALE_MS) return 'stale';
  return 'live';
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- peloton-core`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/peloton-core.ts src/lib/__tests__/peloton-core.test.ts
git commit -m "feat(peloton): pure gap/drop/regroup/staleness core"
```

---

## Task 3: `peloton-channel.ts` — Realtime wrapper + snapshot

**Files:**
- Create: `src/lib/peloton-channel.ts`
- Test: `src/lib/__tests__/peloton-channel.test.ts`

**Interfaces:**
- Consumes: `@/lib/supabase` (`supabase.channel`, `supabase.from`, `supabase.rpc`).
- Produces:
  - `upsertSnapshot(rideId: string, userId: string, pos: { lng: number; lat: number; speedMps?: number | null; heading?: number | null }): Promise<void>`
  - `readSnapshot(rideId: string): Promise<LivePos[]>`
  - `readSpectatorSnapshot(token: string): Promise<{ rideId: string | null; riders: LivePos[] }>`
  - `setLive(rideId: string, userId: string, isLive: boolean): Promise<void>`
  - (`LivePos` re-exported from `peloton-core`.)

- [ ] **Step 1: Write the failing tests**

```typescript
jest.mock('@/lib/supabase', () => {
  const upsert = jest.fn().mockResolvedValue({ error: null });
  const order = jest.fn().mockResolvedValue({
    data: [
      { user_id: 'u1', lng: 1, lat: 2, updated_at: '2026-06-29T00:00:00Z' },
    ],
    error: null,
  });
  const eq = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ eq }));
  const update = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ upsert, select, update }));
  const rpc = jest.fn().mockResolvedValue({
    data: [{ ride_id: 'ride1', user_id: 's1', lng: 3, lat: 4, updated_at: '2026-06-29T00:00:00Z' }],
    error: null,
  });
  return { supabase: { from, rpc }, __mocks: { upsert, from, rpc } };
});

import { upsertSnapshot, readSnapshot, readSpectatorSnapshot } from '@/lib/peloton-channel';

describe('peloton-channel', () => {
  it('upsertSnapshot writes the rider row to live_ride_members', async () => {
    await upsertSnapshot('ride1', 'u1', { lng: 1, lat: 2, speedMps: 5 });
    const { __mocks } = require('@/lib/supabase');
    expect(__mocks.from).toHaveBeenCalledWith('live_ride_members');
    expect(__mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ ride_id: 'ride1', user_id: 'u1', lng: 1, lat: 2, speed_mps: 5, is_live: true }),
      { onConflict: 'ride_id,user_id' },
    );
  });

  it('readSnapshot maps rows to LivePos with epoch updatedAt', async () => {
    const rows = await readSnapshot('ride1');
    expect(rows[0]).toEqual({ userId: 'u1', lng: 1, lat: 2, updatedAt: Date.parse('2026-06-29T00:00:00Z') });
  });

  it('readSpectatorSnapshot calls the token RPC and surfaces the ride id', async () => {
    const { rideId, riders } = await readSpectatorSnapshot('tok');
    const { __mocks } = require('@/lib/supabase');
    expect(__mocks.rpc).toHaveBeenCalledWith('peloton_spectator_view', { p_token: 'tok' });
    expect(rideId).toBe('ride1');
    expect(riders[0].userId).toBe('s1');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- peloton-channel`
Expected: FAIL (`Cannot find module '@/lib/peloton-channel'`).

- [ ] **Step 3: Implement `peloton-channel.ts`**

```typescript
// Thin Supabase Realtime + snapshot wrapper for Live Peloton.
// The live firehose uses broadcast (subscribed in the hook); this module owns
// the bounded snapshot table (latest position per rider) used for late-join,
// spectator, and reconnect backfill.
import { supabase } from '@/lib/supabase';
import type { LivePos } from '@/lib/peloton-core';

export type { LivePos };

type Row = { user_id: string; lng: number; lat: number; updated_at: string; ride_id?: string };
const toPos = (r: Row): LivePos => ({
  userId: r.user_id, lng: r.lng, lat: r.lat, updatedAt: Date.parse(r.updated_at),
});

export async function upsertSnapshot(
  rideId: string, userId: string,
  pos: { lng: number; lat: number; speedMps?: number | null; heading?: number | null },
): Promise<void> {
  const { error } = await supabase.from('live_ride_members').upsert(
    {
      ride_id: rideId, user_id: userId, lng: pos.lng, lat: pos.lat,
      speed_mps: pos.speedMps ?? null, heading: pos.heading ?? null,
      is_live: true, updated_at: new Date().toISOString(),
    },
    { onConflict: 'ride_id,user_id' },
  );
  if (error) throw error;
}

export async function readSnapshot(rideId: string): Promise<LivePos[]> {
  const { data, error } = await supabase
    .from('live_ride_members')
    .select('user_id,lng,lat,updated_at')
    .eq('ride_id', rideId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as Row[]).map(toPos);
}

export async function readSpectatorSnapshot(
  token: string,
): Promise<{ rideId: string | null; riders: LivePos[] }> {
  const { data, error } = await supabase.rpc('peloton_spectator_view', { p_token: token });
  if (error) throw error;
  const rows = data as Row[];
  return { rideId: rows[0]?.ride_id ?? null, riders: rows.map(toPos) };
}

export async function setLive(rideId: string, userId: string, isLive: boolean): Promise<void> {
  const { error } = await supabase
    .from('live_ride_members')
    .update({ is_live: isLive, updated_at: new Date().toISOString() })
    .eq('ride_id', rideId)
    .eq('user_id', userId);
  if (error) throw error;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- peloton-channel`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/peloton-channel.ts src/lib/__tests__/peloton-channel.test.ts
git commit -m "feat(peloton): realtime snapshot upsert/read + spectator RPC client"
```

---

## Task 4: `use-peloton.ts` — session orchestration hook

**Files:**
- Create: `src/hooks/use-peloton.ts`
- Test: `src/hooks/__tests__/use-peloton.test.ts`

**Interfaces:**
- Consumes: `peloton-core` (`computeGaps`, `detectDrops`, `staleness`, `suggestRegroup`), `peloton-channel` (`upsertSnapshot`, `readSnapshot`, `setLive`), `@/lib/supabase` (`channel`).
- Produces: a `mergeLive(snapshot, broadcast, now)` pure helper (exported for test) and the `usePeloton(rideId, route)` hook returning `{ riders, gaps, drops, regroup }`. (The hook's live-location + channel wiring is verified in-browser, not unit-tested; only `mergeLive` is unit-tested here to keep the hook test mock-free.)

- [ ] **Step 1: Write the failing test (pure merge helper)**

```typescript
import { mergeLive } from '@/hooks/use-peloton';

test('mergeLive prefers the newer of snapshot vs broadcast per rider', () => {
  const snapshot = [{ userId: 'u1', lng: 0, lat: 0, updatedAt: 100 }];
  const broadcast = [{ userId: 'u1', lng: 1, lat: 1, updatedAt: 200 }];
  const merged = mergeLive(snapshot, broadcast, 200);
  expect(merged.find((r) => r.userId === 'u1')).toMatchObject({ lng: 1, lat: 1, updatedAt: 200 });
});

test('mergeLive drops riders marked gone', () => {
  const snapshot = [{ userId: 'old', lng: 0, lat: 0, updatedAt: 0 }];
  const merged = mergeLive(snapshot, [], 100_000); // > GONE_MS
  expect(merged).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- use-peloton`
Expected: FAIL (`Cannot find module '@/hooks/use-peloton'`).

- [ ] **Step 3: Implement `use-peloton.ts`**

```typescript
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';
import {
  computeGaps, detectDrops, staleness, suggestRegroup,
  type LivePos, type RiderGap,
} from '@/lib/peloton-core';
import { readSnapshot, setLive, upsertSnapshot } from '@/lib/peloton-channel';

const BROADCAST_MS = 2000;
const SNAPSHOT_MS = 5000; // ponytail: throttle DB writes; broadcast carries the firehose.

/** Pure: keep the newer of snapshot/broadcast per rider, drop those gone. */
export function mergeLive(snapshot: LivePos[], broadcast: LivePos[], now: number): LivePos[] {
  const byId = new Map<string, LivePos>();
  for (const p of [...snapshot, ...broadcast]) {
    const cur = byId.get(p.userId);
    if (!cur || p.updatedAt > cur.updatedAt) byId.set(p.userId, p);
  }
  return [...byId.values()].filter((p) => staleness(p.updatedAt, now) !== 'gone');
}

export function usePeloton(rideId: string, userId: string, route: [number, number][] | null): {
  riders: LivePos[]; gaps: RiderGap[]; drops: string[]; regroup: { lng: number; lat: number } | null;
} {
  const [riders, setRiders] = useState<LivePos[]>([]);
  const droppedRef = useRef<string[]>([]);
  const [drops, setDrops] = useState<string[]>([]);
  const broadcastRef = useRef<Map<string, LivePos>>(new Map());

  useEffect(() => {
    let active = true;
    let locSub: Location.LocationSubscription | undefined;
    let lastSnapshot = 0;
    const channel = supabase.channel(`peloton:${rideId}`, { config: { broadcast: { self: false } } });

    channel.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const p = payload as LivePos;
      broadcastRef.current.set(p.userId, p);
    });
    channel.subscribe();

    const refresh = async () => {
      if (!active) return;
      const snap = await readSnapshot(rideId).catch(() => [] as LivePos[]);
      const merged = mergeLive(snap, [...broadcastRef.current.values()], Date.now());
      setRiders(merged);
      const gaps = computeGaps(merged, route);
      const d = detectDrops(gaps, droppedRef.current);
      droppedRef.current = d.dropped;
      setDrops(d.dropped);
    };
    const poll = setInterval(refresh, BROADCAST_MS);

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return; // view-only
      locSub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (loc) => {
          const p: LivePos = {
            userId, lng: loc.coords.longitude, lat: loc.coords.latitude, updatedAt: Date.now(),
          };
          channel.send({ type: 'broadcast', event: 'pos', payload: p });
          if (Date.now() - lastSnapshot > SNAPSHOT_MS) {
            lastSnapshot = Date.now();
            void upsertSnapshot(rideId, userId, {
              lng: p.lng, lat: p.lat, speedMps: loc.coords.speed, heading: loc.coords.heading,
            });
          }
        },
      );
    })();

    return () => {
      active = false;
      clearInterval(poll);
      locSub?.remove();
      void setLive(rideId, userId, false);
      void supabase.removeChannel(channel);
    };
  }, [rideId, userId, route]);

  return { riders, gaps: computeGaps(riders, route), drops, regroup: suggestRegroup(riders, route) };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- use-peloton`
Expected: PASS (2 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck && git add src/hooks/use-peloton.ts src/hooks/__tests__/use-peloton.test.ts && \
git commit -m "feat(peloton): usePeloton session hook + mergeLive"
```

---

## Task 5: Live map screen — rider dots + Go Live

**Files:**
- Move: `src/app/ride/[id].tsx` → `src/app/ride/[id]/index.tsx` (preserve content + git history via `git mv`)
- Create: `src/app/ride/[id]/live.tsx`
- Modify: `src/app/ride/[id]/index.tsx` — add a "Live Peloton" / "Go Live" button linking to `./live` (shown when the ride is in progress and the user is an active member).

**Interfaces:**
- Consumes: `usePeloton`, the ride's `route.coordinates` (Task 0 type `RouteSnapshot`), session start/end via `supabase.from('live_ride_sessions')`.
- Produces: route `/ride/[id]/live`.

- [ ] **Step 1: Restructure the route folder**

```bash
git mv src/app/ride/\[id\].tsx src/app/ride/\[id\]/index.tsx
```
Run: `npm run typecheck`
Expected: PASS (imports still resolve; run `expo start` once if router types complain, then re-run typecheck).

- [ ] **Step 2: Create the live screen**

Create `src/app/ride/[id]/live.tsx`: full-bleed map (reuse the Explore/Planner web mapbox-gl overlay pattern; native = static map placeholder). On mount, upsert a `live_ride_sessions` row (`ride_id`, `started_by = current user`) via `supabase.from('live_ride_sessions').upsert(..., { onConflict: 'ride_id' })`; call `usePeloton(rideId, userId, route?.coordinates ?? null)`; render one colored dot + avatar per `riders` entry, dimming a rider whose `staleness` is `'stale'`. Header shows a back/X (full-bleed, stack header hidden — match Planner). Use `useLocalSearchParams` for `id` and the current user id from the existing auth/session hook the app already uses.

- [ ] **Step 3: Add the entry button on ride detail**

In `src/app/ride/[id]/index.tsx`, add a button "🟢 Go Live" (or "Join Live Peloton") that `router.push('/ride/' + id + '/live')`, visible when the current user is an active member/host and the ride is in progress (`deriveRideState(...) === 'completed'` means started — reuse existing helpers; show from `startAt <= now` until `endAt`/finish).

- [ ] **Step 4: Verify in a real browser (two sessions)**

Start the preview dev server `hillwise-web` (port 8088). Log in as two different riders in two browser sessions, both members of the same in-progress ride, open `/ride/<id>/live` in each. Confirm each rider's dot appears and moves in the other session (use browser devtools geolocation override to simulate movement). Screenshot both. (Headless preview can't paint GL tiles — must be a real browser.)

- [ ] **Step 5: Typecheck, test, commit**

```bash
npm run typecheck && npm test && \
git add src/app/ride && git commit -m "feat(peloton): live map screen with rider dots + Go Live entry"
```

---

## Task 6: Gap distance labels

**Files:**
- Modify: `src/app/ride/[id]/live.tsx`

**Interfaces:**
- Consumes: `gaps` from `usePeloton`.

- [ ] **Step 1: Render gap labels**

In `live.tsx`, for each rider dot show a label from the matching `gaps` entry: front rider (`gapM === 0`) shows "Front"; others show formatted distance behind ("+0.4 km" / "+320 m"). Add a small pure formatter inline or reuse an existing distance formatter (check `src/lib/` for one — e.g. effort/route stats already format meters; reuse rather than re-add). If none fits, add `formatGap(m: number): string` to `peloton-core.ts` with a test (`820 → "+0.8 km"`, `120 → "+120 m"`, `0 → "Front"`).

- [ ] **Step 2: If `formatGap` was added — test it**

Run: `npm test -- peloton-core`
Expected: PASS (including the new `formatGap` cases).

- [ ] **Step 3: Verify in browser**

On the two-session live map from Task 5, confirm the trailing rider shows a sensible "+X km/m" gap that shrinks/grows as you move the simulated location. Screenshot.

- [ ] **Step 4: Typecheck, test, commit**

```bash
npm run typecheck && npm test && \
git add src/app/ride src/lib/peloton-core.ts src/lib/__tests__/peloton-core.test.ts && \
git commit -m "feat(peloton): gap distance labels on the live map"
```

---

## Task 7: Drop alerts + No-Drop toggle + Regroup

**Files:**
- Modify: `src/app/ride/[id]/live.tsx`

**Interfaces:**
- Consumes: `drops`, `regroup`, `riders` from `usePeloton`; `live_ride_sessions.no_drop` / `regroup_lng` / `regroup_lat`.

- [ ] **Step 1: Drop banner**

In `live.tsx`, when `drops` is non-empty, show a top banner naming dropped riders ("Dropped Jay · 2.0 km back" — resolve names from the roster the detail screen already loads / `ride_members.profile`). Banner auto-clears when `drops` empties (driven by the core hysteresis).

- [ ] **Step 2: No-Drop toggle (host)**

Host-only toggle that updates `live_ride_sessions.no_drop`. Subscribe to the session row (poll alongside the existing snapshot refresh, or `supabase.channel` postgres_changes on the row) so all riders see it. When `no_drop` is on and any rider is dropped, show a persistent "No-Drop: ease up — riders behind" hint to everyone.

- [ ] **Step 3: Set Regroup (host)**

Host-only "Set regroup here" → write `suggestRegroup(...)` (or current map center) to `live_ride_sessions.regroup_lng/lat`. All riders render a regroup pin from those columns. "Clear" sets them null.

- [ ] **Step 4: Verify in browser (two sessions)**

With two riders, move the trailing rider's simulated location >500 m back → confirm the lead session shows the drop banner; move back <350 m → banner clears (hysteresis). Toggle No-Drop and set a regroup pin from the host session; confirm the other session sees both. Screenshot the drop banner + regroup pin.

- [ ] **Step 5: Typecheck, test, commit**

```bash
npm run typecheck && npm test && \
git add src/app/ride && git commit -m "feat(peloton): drop alerts, No-Drop toggle, regroup pin"
```

---

## Task 8: Spectator track link (web)

**Files:**
- Create: `src/app/watch/[token].tsx`
- Modify: `src/app/ride/[id]/live.tsx` — "Share track" button that copies the spectator URL `<webOrigin>/watch/<spectator_token>` (read the token from the `live_ride_sessions` row).

**Interfaces:**
- Consumes: `readSpectatorSnapshot(token)` from `peloton-channel`; the broadcast channel (read-only).

- [ ] **Step 1: Create the spectator screen**

Create `src/app/watch/[token].tsx` (web-only view): on mount call `readSpectatorSnapshot(token)` → `{ rideId, riders }`. Render the initial dots from `riders`; if `rideId` is non-null, subscribe read-only to `supabase.channel('peloton:' + rideId)` (`broadcast` event `pos`) for live updates, merging with `mergeLive` (import from `@/hooks/use-peloton`). Render dots only — no controls, no own location, no host actions. Poll `readSpectatorSnapshot` every ~5s as a fallback/backfill (re-renders empty once the session ends and the token returns no rows).

- [ ] **Step 2: Wire the Share button**

In `live.tsx`, add "Share track" → build `${window.location.origin}/watch/${token}` and copy to clipboard (web) / share sheet (native via `expo-sharing` or `Share` from react-native, matching how existing Share actions in `ride-actions.tsx` work — reuse that pattern).

- [ ] **Step 3: Verify in browser**

From an in-progress live ride (Task 5 two-session setup), click "Share track", open the copied `/watch/<token>` URL in a third browser tab (logged out / incognito). Confirm rider dots render and update live without any login. Screenshot. Confirm that after the session ends (set `ended_at`), the spectator page shows no live riders (token dead).

- [ ] **Step 4: Typecheck, test, commit**

```bash
npm run typecheck && npm test && \
git add src/app/watch src/app/ride && \
git commit -m "feat(peloton): spectator track link (web)"
```

---

## Final verification

- [ ] `npm run typecheck` clean.
- [ ] `npm test` green (full suite; expect ~+11 new tests over the 196 baseline).
- [ ] Web browser two-session demo: dots, gaps, drop/clear hysteresis, No-Drop, regroup, spectator link — all confirmed with screenshots in `Artifacts/`.
- [ ] Update `Plans/ROADMAP.md`: mark Live Peloton shipped; note native realtime/map verify still owed on an EAS dev build; note background-GPS as the unlocking follow-up.
- [ ] Note in ROADMAP runtime section: foreground-only streaming (dot goes stale when app backgrounded) is expected until the background-GPS project lands.
```
