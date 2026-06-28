# Explore Map Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the `(tabs)/index.tsx` "Plan" screen into an AllTrails-style Explore screen — full-bleed map, floating Routes panel (web) / bottom sheet (mobile), filter chips, pagination, collections carousel — wired to real public routes plus seeded rating/popularity/surface and seeded collections.

**Architecture:** A new Explore screen holds query state (center, radius, filters, page, selection) and feeds three consumers from one react-query result: the route-list panel/sheet, the pagination control, and the map overlays. Map is platform-split — `explore-map.web.tsx` (interactive mapbox-gl) + `explore-map.tsx` (static `RouteMap` fallback), mirroring the existing `nav-map` pair. The A→B planner moves verbatim to a `/plan` stack screen reached by the "Plan New" chip.

**Tech Stack:** Expo Router, React Native (web/iOS/Android), TypeScript, `mapbox-gl` (web), `@tanstack/react-query`, Supabase, `react-native-gesture-handler` + `react-native-reanimated` (already installed — used for the mobile sheet), Jest.

## Global Constraints

- Node ≥ 22.
- Table is `public.saved_routes` (NOT `routes`). Public routes = `is_public = true`. Columns: `id, user_id, origin_label, origin_lng, origin_lat, dest_label, dest_lng, dest_lat, vehicle, distance_m, ascent_m, descent_m, effort_score, effort_bucket, geometry(jsonb), created_at, is_public`.
- `effort_bucket` already exists and is `'Easy' | 'Moderate' | 'Hard'` (hilliness/effort). Difficulty in this feature is a SEPARATE distance+ascent derivation; keep both.
- Migrations are applied to the live project `rsjchyjyhxbpssfzobzf` via the Supabase Management API with `curl` and `$SUPABASE_ACCESS_TOKEN` (the MCP runs unauthed here). Regen types the same way. Do NOT rely on a local Supabase CLI.
- Add NO new npm dependency. The mobile sheet uses the already-installed gesture-handler + reanimated; if that proves heavy, fall back to a peek/expand toggle (no gesture math). ponytail: do not add `@gorhom/bottom-sheet`.
- TDD: every logic task is RED → GREEN → commit. tsc clean + full jest suite green before each commit. Follow existing test patterns in `src/lib/__tests__/routes-get.test.ts` and `src/components/__tests__/route-card.test.tsx`.
- Verify web in the `hillwise-web` preview (port 8088) at the end of each phase. Native interactive map is out of scope (static fallback) — do not block on it.

---

## Phase 0 — Data layer

### Task 0.1: Difficulty derivation

**Files:**
- Create: `src/lib/difficulty.ts`
- Test: `src/lib/__tests__/difficulty.test.ts`

**Interfaces:**
- Produces: `type Difficulty = 'Easy' | 'Moderate' | 'Hard'`; `difficultyFromMetrics(distanceM: number, ascentM: number): Difficulty`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/difficulty.test.ts
import { difficultyFromMetrics } from '@/lib/difficulty';

const MI = 1609.34;
const FT = 0.3048;

describe('difficultyFromMetrics', () => {
  it('Easy when short and low ascent', () => {
    expect(difficultyFromMetrics(3 * MI, 100 * FT)).toBe('Easy');
  });
  it('Hard when long', () => {
    expect(difficultyFromMetrics(13 * MI, 100 * FT)).toBe('Hard');
  });
  it('Hard when steep', () => {
    expect(difficultyFromMetrics(3 * MI, 1600 * FT)).toBe('Hard');
  });
  it('Moderate in between', () => {
    expect(difficultyFromMetrics(7 * MI, 600 * FT)).toBe('Moderate');
  });
  it('boundary: exactly Easy ceiling stays Easy', () => {
    expect(difficultyFromMetrics(4.99 * MI, 249 * FT)).toBe('Easy');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest difficulty -t difficultyFromMetrics`
Expected: FAIL — `difficultyFromMetrics` not exported.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/difficulty.ts
// Trail difficulty derived from length + climb (distinct from effort_bucket, which
// is hilliness only). Thresholds are tunable; see spec 2026-06-28.
export type Difficulty = 'Easy' | 'Moderate' | 'Hard';

const MI = 1609.34;
const FT = 0.3048;

export function difficultyFromMetrics(distanceM: number, ascentM: number): Difficulty {
  const mi = distanceM / MI;
  const ft = ascentM / FT;
  if (mi > 12 || ft > 1500) return 'Hard';
  if (mi < 5 && ft < 250) return 'Easy';
  return 'Moderate';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest difficulty`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/difficulty.ts src/lib/__tests__/difficulty.test.ts
git commit -m "feat(explore): derive trail difficulty from distance + ascent"
```

---

### Task 0.2: Migration `0015` — columns, collections, seed

**Files:**
- Create: `supabase/migrations/0015_explore.sql`

**Interfaces:**
- Produces: `saved_routes.rating numeric`, `saved_routes.rating_count int`, `saved_routes.completed_count int`, `saved_routes.surface text`; tables `public.collections`, `public.collection_routes`. All public-readable.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0015_explore.sql
-- Explore screen: seeded discovery attributes on routes + collections.

-- 1. Seeded discovery columns on saved_routes.
alter table public.saved_routes
  add column if not exists rating          numeric,
  add column if not exists rating_count    integer not null default 0,
  add column if not exists completed_count integer not null default 0,
  add column if not exists surface         text;

-- Seed plausible values for existing public routes so the UI looks full.
update public.saved_routes set
  rating          = round((4.2 + random() * 0.7)::numeric, 1),
  rating_count    = (50 + floor(random() * 600))::int,
  completed_count = (40 + floor(random() * 500))::int,
  surface         = (array['paved','gravel','mixed'])[1 + floor(random() * 3)::int]
where is_public = true and rating is null;

-- 2. Collections.
create table if not exists public.collections (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  subtitle   text,
  cover_url  text,
  center_lat double precision,
  center_lng double precision,
  created_at timestamptz not null default now()
);
alter table public.collections enable row level security;
drop policy if exists collections_select on public.collections;
create policy collections_select on public.collections for select to public using (true);

create table if not exists public.collection_routes (
  collection_id uuid not null references public.collections(id) on delete cascade,
  route_id      uuid not null references public.saved_routes(id) on delete cascade,
  position      integer not null default 0,
  primary key (collection_id, route_id)
);
alter table public.collection_routes enable row level security;
drop policy if exists collection_routes_select on public.collection_routes;
create policy collection_routes_select on public.collection_routes for select to public using (true);

-- 3. Seed Bay Area collections (cover photos are royalty-free Unsplash hotlinks).
insert into public.collections (title, subtitle, cover_url, center_lat, center_lng)
values
  ('Bay Area Ridge Trail — Hiking the backbone of The Bay',
   'Ridge-line routes with the best views', 'https://images.unsplash.com/photo-1551632811-561732d1e306?w=800',
   37.83, -122.48),
  ('Coastal classics', 'Ocean-side rides from the Headlands to Pacifica',
   'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800', 37.76, -122.51),
  ('City climbs', 'Short, punchy hills inside San Francisco',
   'https://images.unsplash.com/photo-1521747116042-5a810fda9664?w=800', 37.77, -122.43)
on conflict do nothing;
```

- [ ] **Step 2: Apply via Management API**

Run (from repo root; `$SUPABASE_ACCESS_TOKEN` must be set):

```bash
curl -sS -X POST \
  "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0015_explore.sql)"
```

Expected: JSON `[]` or row-count result, no `error` key.

- [ ] **Step 3: Regen TypeScript types**

```bash
curl -sS "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/types/typescript" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | jq -r '.types' > src/lib/database.types.ts
```

(If the project does not keep a generated types file, skip this step — confirm by checking whether `src/lib/database.types.ts` exists first.)

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0015_explore.sql src/lib/database.types.ts 2>/dev/null
git commit -m "feat(explore): migration 0015 — discovery columns + collections + seed"
```

---

### Task 0.3: Explore queries

**Files:**
- Create: `src/lib/explore.ts`
- Test: `src/lib/__tests__/explore.test.ts`

**Interfaces:**
- Consumes: the Supabase client from `src/lib/supabase.ts` (named `supabase`), `difficultyFromMetrics` (Task 0.1), `LngLat` from `@/lib/types`.
- Produces:
  - `type ExploreRoute = { id, name, distanceM, ascentM, descentM, vehicle, rating, ratingCount, completedCount, surface, difficulty, durationMin, distanceMi, geometry, originLng, originLat, distanceFromCenterMi }`
  - `type ExploreFilters = { difficulty?: Difficulty[]; vehicle?: Vehicle[]; minDistanceMi?: number; maxDistanceMi?: number; minAscentFt?: number; maxAscentFt?: number; surface?: string[] }`
  - `async function listPublicRoutes(opts: { near: LngLat; radiusMi: number; filters?: ExploreFilters; page?: number; pageSize?: number }): Promise<{ items: ExploreRoute[]; total: number; page: number; pageCount: number }>`
  - `async function listCollectionsNearby(near: LngLat): Promise<Collection[]>` where `type Collection = { id; title; subtitle; coverUrl; centerLat; centerLng }`
  - `function haversineMi(a: LngLat, b: LngLat): number` (exported for reuse + tests)

**Implementation notes:** Postgres has no cheap geo-distance without PostGIS, which is not enabled. So `listPublicRoutes` fetches public routes (bounded by `pageSize * page * 4` rows ordered by `created_at desc` as a coarse cap), then sorts/filters/paginates in JS by `haversineMi(near, {origin_lng, origin_lat})`. ponytail: PostGIS + RPC only if route volume outgrows this; comment the ceiling in the file.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/__tests__/explore.test.ts
import { haversineMi, listPublicRoutes } from '@/lib/explore';

jest.mock('@/lib/supabase', () => {
  const rows = [
    mk('a', 37.77, -122.42, 3, 100, 'Easy-ish'),     // ~0 mi from SF
    mk('b', 37.80, -122.27, 20, 100, 'far/long'),     // ~9 mi away, long
    mk('c', 37.86, -122.48, 5, 1600, 'steep'),        // Headlands, steep
  ];
  function mk(id, lat, lng, mi, ft, label) {
    return {
      id, origin_label: label, dest_label: 'X', vehicle: 'bike',
      origin_lng: lng, origin_lat: lat, dest_lng: lng, dest_lat: lat,
      distance_m: mi * 1609.34, ascent_m: ft * 0.3048, descent_m: 0,
      rating: 4.5, rating_count: 100, completed_count: 200, surface: 'paved',
      geometry: { coordinates: [[lng, lat]] },
    };
  }
  return {
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }),
      }),
    },
  };
});

const SF = { lng: -122.42, lat: 37.77 };

describe('haversineMi', () => {
  it('~0 for same point', () => {
    expect(haversineMi(SF, SF)).toBeLessThan(0.01);
  });
});

describe('listPublicRoutes', () => {
  it('sorts nearest-first and tags distance', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50 });
    expect(r.items[0].id).toBe('a');
    expect(r.items[0].distanceFromCenterMi).toBeLessThan(1);
    expect(r.total).toBe(3);
  });
  it('derives difficulty', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50 });
    const byId = Object.fromEntries(r.items.map((x) => [x.id, x.difficulty]));
    expect(byId.b).toBe('Hard');   // long
    expect(byId.c).toBe('Hard');   // steep
    expect(byId.a).toBe('Easy');
  });
  it('filters by difficulty', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50, filters: { difficulty: ['Easy'] } });
    expect(r.items.map((x) => x.id)).toEqual(['a']);
  });
  it('excludes routes beyond radius', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 5 });
    expect(r.items.map((x) => x.id)).not.toContain('b');
  });
  it('paginates', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50, page: 1, pageSize: 2 });
    expect(r.items).toHaveLength(2);
    expect(r.pageCount).toBe(2);
  });
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx jest explore`
Expected: FAIL — module `@/lib/explore` not found.

- [ ] **Step 3: Implement**

```ts
// src/lib/explore.ts
// Explore discovery queries. No PostGIS — public routes are fetched coarsely then
// sorted/filtered/paginated in JS by haversine distance from the search center.
// ponytail: O(n) JS sort; move to a PostGIS RPC only if public-route volume grows large.
import { supabase } from '@/lib/supabase';
import { difficultyFromMetrics, type Difficulty } from '@/lib/difficulty';
import type { LngLat, Vehicle } from '@/lib/types';

const MI = 1609.34;
const FT = 0.3048;
const ROW_CAP = 500;

export type ExploreRoute = {
  id: string;
  name: string;
  distanceM: number;
  ascentM: number;
  descentM: number;
  vehicle: Vehicle;
  rating: number | null;
  ratingCount: number;
  completedCount: number;
  surface: string | null;
  difficulty: Difficulty;
  durationMin: number;
  distanceMi: number;
  geometry: { coordinates: LngLat[] | number[][] };
  originLng: number;
  originLat: number;
  distanceFromCenterMi: number;
};

export type ExploreFilters = {
  difficulty?: Difficulty[];
  vehicle?: Vehicle[];
  minDistanceMi?: number;
  maxDistanceMi?: number;
  minAscentFt?: number;
  maxAscentFt?: number;
  surface?: string[];
};

export type Collection = {
  id: string;
  title: string;
  subtitle: string | null;
  coverUrl: string | null;
  centerLat: number | null;
  centerLng: number | null;
};

export function haversineMi(a: LngLat, b: LngLat): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Rough trip-time estimate by vehicle for the "01:19 h" display.
const SPEED_MPH: Record<Vehicle, number> = { bike: 11, ebike: 15, scooter: 12, walk: 3 };

function toExplore(row: any, near: LngLat): ExploreRoute {
  const distanceMi = row.distance_m / MI;
  const speed = SPEED_MPH[row.vehicle as Vehicle] ?? 11;
  return {
    id: row.id,
    name: row.origin_label,
    distanceM: row.distance_m,
    ascentM: row.ascent_m,
    descentM: row.descent_m,
    vehicle: row.vehicle,
    rating: row.rating ?? null,
    ratingCount: row.rating_count ?? 0,
    completedCount: row.completed_count ?? 0,
    surface: row.surface ?? null,
    difficulty: difficultyFromMetrics(row.distance_m, row.ascent_m),
    durationMin: Math.round((distanceMi / speed) * 60),
    distanceMi,
    geometry: row.geometry,
    originLng: row.origin_lng,
    originLat: row.origin_lat,
    distanceFromCenterMi: haversineMi(near, { lng: row.origin_lng, lat: row.origin_lat }),
  };
}

function passes(r: ExploreRoute, f: ExploreFilters): boolean {
  if (f.difficulty?.length && !f.difficulty.includes(r.difficulty)) return false;
  if (f.vehicle?.length && !f.vehicle.includes(r.vehicle)) return false;
  if (f.minDistanceMi != null && r.distanceMi < f.minDistanceMi) return false;
  if (f.maxDistanceMi != null && r.distanceMi > f.maxDistanceMi) return false;
  const ascentFt = r.ascentM / FT;
  if (f.minAscentFt != null && ascentFt < f.minAscentFt) return false;
  if (f.maxAscentFt != null && ascentFt > f.maxAscentFt) return false;
  if (f.surface?.length && !(r.surface && f.surface.includes(r.surface))) return false;
  return true;
}

export async function listPublicRoutes(opts: {
  near: LngLat;
  radiusMi: number;
  filters?: ExploreFilters;
  page?: number;
  pageSize?: number;
}): Promise<{ items: ExploreRoute[]; total: number; page: number; pageCount: number }> {
  const { near, radiusMi, filters = {}, page = 0, pageSize = 12 } = opts;
  const { data, error } = await supabase
    .from('saved_routes')
    .select('*')
    .eq('is_public', true)
    .order('created_at', { ascending: false })
    .limit(ROW_CAP);
  if (error) throw error;

  const all = (data ?? [])
    .map((row) => toExplore(row, near))
    .filter((r) => r.distanceFromCenterMi <= radiusMi)
    .filter((r) => passes(r, filters))
    .sort((a, b) => a.distanceFromCenterMi - b.distanceFromCenterMi);

  const total = all.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = page * pageSize;
  return { items: all.slice(start, start + pageSize), total, page, pageCount };
}

export async function listCollectionsNearby(near: LngLat): Promise<Collection[]> {
  const { data, error } = await supabase.from('collections').select('*');
  if (error) throw error;
  return (data ?? [])
    .map((c: any) => ({
      id: c.id,
      title: c.title,
      subtitle: c.subtitle,
      coverUrl: c.cover_url,
      centerLat: c.center_lat,
      centerLng: c.center_lng,
    }))
    .sort((a, b) => {
      const da = a.centerLat != null ? haversineMi(near, { lng: a.centerLng!, lat: a.centerLat }) : 1e9;
      const db = b.centerLat != null ? haversineMi(near, { lng: b.centerLng!, lat: b.centerLat }) : 1e9;
      return da - db;
    });
}
```

> NOTE for implementer: the test mocks the query chain as `.select().eq().order().limit()`. Keep that exact call order in `listPublicRoutes`. If `src/lib/supabase.ts` exports the client under a different name, adjust the import and the test mock together.

- [ ] **Step 4: Run to verify pass**

Run: `npx jest explore`
Expected: PASS (7 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npx tsc --noEmit && git add src/lib/explore.ts src/lib/__tests__/explore.test.ts
git commit -m "feat(explore): listPublicRoutes + listCollectionsNearby queries"
```

---

## Phase 1 — Shell: move planner, route list, pagination

### Task 1.1: Move the A→B planner to `/plan`

**Files:**
- Create: `src/app/plan.tsx` (the current planner body)
- Modify: `src/app/(tabs)/index.tsx` (will be replaced in Task 1.4 — for now leave it; this task only adds `/plan`)
- Modify: `src/app/_layout.tsx` (register `plan` stack screen with title "Plan a ride")

**Interfaces:**
- Produces: a navigable `/plan` route rendering the existing planner.

- [ ] **Step 1:** Copy the entire current contents of `src/app/(tabs)/index.tsx` into `src/app/plan.tsx`. Rename the default export component from `Plan` to `PlanScreen`. No logic changes.

- [ ] **Step 2:** In `src/app/_layout.tsx`, add a `<Stack.Screen name="plan" options={{ title: 'Plan a ride', presentation: 'card' }} />` alongside the other stack screens (match the existing registration style for `navigate`, `settings`, etc.).

- [ ] **Step 3: Verify it loads**

Run: start `hillwise-web` preview, navigate to `/plan`, confirm the planner renders and "Find routes" works (or shows demo mode).
Expected: planner screen renders identically to the old tab.

- [ ] **Step 4: Commit**

```bash
git add src/app/plan.tsx src/app/_layout.tsx
git commit -m "feat(explore): move A→B planner to /plan stack screen"
```

---

### Task 1.2: Pagination component

**Files:**
- Create: `src/components/pagination.tsx`
- Create: `src/lib/page-window.ts` (pure pill-window logic)
- Test: `src/lib/__tests__/page-window.test.ts`

**Interfaces:**
- Produces: `function pageWindow(current: number, pageCount: number): (number | 'ellipsis')[]` (0-indexed pages, returns 1-indexed display tokens); `<Pagination current total pageSize pageCount onChange />`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/page-window.test.ts
import { pageWindow } from '@/lib/page-window';

describe('pageWindow', () => {
  it('shows all when few pages', () => {
    expect(pageWindow(0, 3)).toEqual([1, 2, 3]);
  });
  it('first window with trailing ellipsis + last', () => {
    expect(pageWindow(0, 84)).toEqual([1, 2, 3, 'ellipsis', 84]);
  });
  it('middle window with both ellipses', () => {
    expect(pageWindow(40, 84)).toEqual([1, 'ellipsis', 41, 'ellipsis', 84]);
  });
  it('last window', () => {
    expect(pageWindow(83, 84)).toEqual([1, 'ellipsis', 82, 83, 84]);
  });
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx jest page-window`
Expected: FAIL — not exported.

- [ ] **Step 3: Implement the pure logic**

```ts
// src/lib/page-window.ts
// Returns 1-indexed page tokens to render given a 0-indexed current page.
export function pageWindow(current: number, pageCount: number): (number | 'ellipsis')[] {
  const cur = current + 1; // to 1-indexed
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const out: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, cur - 1);
  const end = Math.min(pageCount - 1, cur + 1);
  if (start > 2) out.push('ellipsis');
  for (let p = start; p <= end; p++) out.push(p);
  if (end < pageCount - 1) out.push('ellipsis');
  out.push(pageCount);
  return out;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx jest page-window`
Expected: PASS (4 tests).

- [ ] **Step 5: Implement the component**

```tsx
// src/components/pagination.tsx
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/use-theme';
import { pageWindow } from '@/lib/page-window';

export function Pagination({
  current, total, pageSize, pageCount, onChange,
}: { current: number; total: number; pageSize: number; pageCount: number; onChange: (page: number) => void }) {
  const colors = useTheme();
  const from = total === 0 ? 0 : current * pageSize + 1;
  const to = Math.min(total, (current + 1) * pageSize);
  return (
    <View>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {from}-{to} of {total}+
      </Text>
      <View style={styles.row}>
        <Pressable disabled={current === 0} onPress={() => onChange(current - 1)} style={styles.arrow}>
          <Ionicons name="arrow-back" size={18} color={current === 0 ? colors.textSecondary : colors.text} />
        </Pressable>
        {pageWindow(current, pageCount).map((tok, i) =>
          tok === 'ellipsis' ? (
            <Text key={`e${i}`} style={[styles.pill, { color: colors.textSecondary }]}>…</Text>
          ) : (
            <Pressable key={tok} onPress={() => onChange(tok - 1)}
              style={[styles.pill, tok - 1 === current && { backgroundColor: colors.accent }]}>
              <Text style={{ color: tok - 1 === current ? '#fff' : colors.text }}>{tok}</Text>
            </Pressable>
          ),
        )}
        <Pressable disabled={current >= pageCount - 1} onPress={() => onChange(current + 1)} style={styles.arrow}>
          <Ionicons name="arrow-forward" size={18}
            color={current >= pageCount - 1 ? colors.textSecondary : colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  pill: { minWidth: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
```

- [ ] **Step 6: Commit**

```bash
git add src/components/pagination.tsx src/lib/page-window.ts src/lib/__tests__/page-window.test.ts
git commit -m "feat(explore): pagination control + pill-window logic"
```

---

### Task 1.3: Explore route card

**Files:**
- Create: `src/components/explore-route-card.tsx`
- Test: `src/components/__tests__/explore-route-card.test.tsx`

**Interfaces:**
- Consumes: `ExploreRoute` (Task 0.3), `staticMapUrl` from `@/lib/static-map`, `useTheme`.
- Produces: `<ExploreRouteCard route={ExploreRoute} onPress={() => void} />`.

- [ ] **Step 1: Write the failing test** (follow `route-card.test.tsx` render pattern)

```tsx
// src/components/__tests__/explore-route-card.test.tsx
import { render } from '@testing-library/react-native';
import { ExploreRouteCard } from '@/components/explore-route-card';
import type { ExploreRoute } from '@/lib/explore';

const route: ExploreRoute = {
  id: '1', name: 'Fern Creek and Hillside Loop', distanceM: 4926, ascentM: 30.5,
  descentM: 30.5, vehicle: 'bike', rating: 4.9, ratingCount: 200, completedCount: 485,
  surface: 'paved', difficulty: 'Easy', durationMin: 79, distanceMi: 3.06,
  geometry: { coordinates: [] }, originLng: -122.4, originLat: 37.8, distanceFromCenterMi: 2,
};

it('shows name, rating, popularity, difficulty, stats', () => {
  const { getByText } = render(<ExploreRouteCard route={route} onPress={() => {}} />);
  getByText('Fern Creek and Hillside Loop');
  getByText('Easy');
  getByText('4.9');
  getByText('485');
  getByText(/3\.06 mi/);
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx jest explore-route-card`
Expected: FAIL — component missing.

- [ ] **Step 3: Implement** (thumbnail via `staticMapUrl(route.geometry.coordinates)`; durations formatted `HH:MM h`; difficulty badge colored Easy=green/Moderate=orange/Hard=red). Follow the existing `route-card.tsx` styling idiom (card surface, `colors.backgroundElement`, `Spacing`).

```tsx
// src/components/explore-route-card.tsx
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { staticMapUrl } from '@/lib/static-map';
import type { ExploreRoute } from '@/lib/explore';

const BADGE: Record<string, string> = { Easy: '#4f8f3a', Moderate: '#c9772b', Hard: '#b23a3a' };

function hm(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} h`;
}

export function ExploreRouteCard({ route, onPress }: { route: ExploreRoute; onPress: () => void }) {
  const colors = useTheme();
  const coords = (route.geometry?.coordinates ?? []) as any[];
  return (
    <Pressable onPress={onPress} style={[styles.card, { backgroundColor: colors.background }]}>
      <Image source={{ uri: coords.length ? staticMapUrl(coords as any, { width: 160, height: 120 }) : undefined }}
        style={styles.thumb} contentFit="cover" />
      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: BADGE[route.difficulty] }]}>
          <Text style={styles.badgeText}>{route.difficulty}</Text>
        </View>
        <View style={styles.meta}>
          {route.rating != null && (
            <View style={styles.metaItem}>
              <Ionicons name="star" size={13} color="#e6a700" />
              <Text style={[styles.metaText, { color: colors.text }]}>{route.rating.toFixed(1)}</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <Ionicons name="people" size={13} color={colors.textSecondary} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>{route.completedCount}</Text>
          </View>
        </View>
        <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{route.name}</Text>
        <View style={styles.statsRow}>
          <Text style={[styles.stats, { color: colors.textSecondary }]}>{hm(route.durationMin)}</Text>
          <Text style={[styles.stats, { color: colors.textSecondary }]}>· {route.distanceMi.toFixed(2)} mi ·</Text>
          <Ionicons name="trending-up" size={13} color={colors.textSecondary} />
          <Text style={[styles.stats, { color: colors.textSecondary }]}>{Math.round(route.ascentM / 0.3048)} ft</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.one, borderRadius: 12 },
  thumb: { width: 80, height: 80, borderRadius: 10, backgroundColor: '#ddd' },
  body: { flex: 1, gap: 2 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  meta: { flexDirection: 'row', gap: 12, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { fontSize: 12, fontWeight: '600' },
  name: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  stats: { fontSize: 12 },
});
```

> NOTE: confirm `staticMapUrl`'s signature in `src/lib/static-map.ts` before wiring — adapt the `{ width, height }` options arg to its real shape. If it takes positional args, match them.

- [ ] **Step 4: Run to verify pass**

Run: `npx jest explore-route-card`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/explore-route-card.tsx src/components/__tests__/explore-route-card.test.tsx
git commit -m "feat(explore): explore route card (difficulty badge, rating, popularity)"
```

---

### Task 1.4: Explore screen shell (list + pagination + static map backdrop)

**Files:**
- Create: `src/components/explore-map.tsx` (native/default static backdrop)
- Create: `src/components/explore-map.web.tsx` (web — Phase 1 stub: a non-interactive mapbox-gl map centered on `center`; overlays come in Phase 2)
- Replace: `src/app/(tabs)/index.tsx` (Explore screen)
- Modify: `src/app/(tabs)/_layout.tsx` (rename `index` tab title `Plan` → `Explore`, icon → `map-outline`)

**Interfaces:**
- Consumes: `listPublicRoutes`, `listCollectionsNearby` (Task 0.3), `ExploreRouteCard` (1.3), `Pagination` (1.2), `getCurrentLocation` from `@/lib/location`.
- Produces: `<ExploreMap center radiusMi routes selectedId onSelect onMapClick />` (props stable across phases; Phase 1 native+web ignore overlays).

- [ ] **Step 1:** `explore-map.tsx` (static backdrop):

```tsx
// src/components/explore-map.tsx
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import type { LngLat } from '@/lib/types';
import type { ExploreRoute } from '@/lib/explore';

export type ExploreMapProps = {
  center: LngLat;
  radiusMi: number;
  routes: ExploreRoute[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMapClick?: (p: LngLat) => void;
};

export function ExploreMap({ center }: ExploreMapProps) {
  if (!isMapboxConfigured) return <View style={[styles.fill, { backgroundColor: '#cfe3d6' }]} />;
  const uri =
    `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/` +
    `${center.lng},${center.lat},10,0/600x900?access_token=${MAPBOX_TOKEN}`;
  return (
    <View style={styles.fill}>
      <Image source={{ uri }} style={styles.fill} contentFit="cover" />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { ...StyleSheet.absoluteFillObject } });
```

- [ ] **Step 2:** `explore-map.web.tsx` (Phase-1 plain map; Phase 2 adds overlays). Mirror the init pattern from `nav-map.web.tsx` (import `mapbox-gl/dist/mapbox-gl.css`, set `mapboxgl.accessToken = MAPBOX_TOKEN`, create map in a `useEffect`, center on `center`, style `mapbox://styles/mapbox/outdoors-v12`). Export the same `ExploreMapProps` type and `ExploreMap` component name.

- [ ] **Step 3:** Replace `src/app/(tabs)/index.tsx` with the Explore screen:

```tsx
// src/app/(tabs)/index.tsx
// Explore: full-bleed map with a floating Routes panel (web) / bottom sheet (mobile),
// listing public routes near the user's location. The A→B planner lives at /plan.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ExploreMap } from '@/components/explore-map';
import { ExploreRouteCard } from '@/components/explore-route-card';
import { Pagination } from '@/components/pagination';
import { useTheme } from '@/hooks/use-theme';
import { getCurrentLocation } from '@/lib/location';
import { listPublicRoutes, type ExploreFilters } from '@/lib/explore';
import type { LngLat } from '@/lib/types';

const SF: LngLat = { lng: -122.4194, lat: 37.7749 };
const PAGE_SIZE = 12;

export default function Explore() {
  const colors = useTheme();
  const [center, setCenter] = useState<LngLat>(SF);
  const [radiusMi] = useState(19);
  const [filters] = useState<ExploreFilters>({});
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    getCurrentLocation().then((p) => p && setCenter(p));
  }, []);

  const { data } = useQuery({
    queryKey: ['explore', center, radiusMi, filters, page],
    queryFn: () => listPublicRoutes({ near: center, radiusMi, filters, page, pageSize: PAGE_SIZE }),
  });

  const routes = data?.items ?? [];

  const panel = (
    <View style={[styles.panel, { backgroundColor: colors.background }]}>
      <View style={styles.panelHead}>
        <Text style={[styles.title, { color: colors.text }]}>Routes</Text>
        <Pressable onPress={() => router.push('/plan')}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>+ Plan New</Text>
        </Pressable>
      </View>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {data ? `${data.total === 0 ? 0 : page * PAGE_SIZE + 1}-${Math.min(data.total, (page + 1) * PAGE_SIZE)} of ${data.total}+ routes` : '…'}
      </Text>
      <ScrollView style={styles.list} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
        {routes.length === 0 ? (
          <Text style={{ color: colors.textSecondary, padding: 16 }}>
            No routes nearby. Try a wider radius or tap “Plan New”.
          </Text>
        ) : (
          routes.map((r) => (
            <ExploreRouteCard key={r.id} route={r} onPress={() => router.push(`/route/${r.id}`)} />
          ))
        )}
      </ScrollView>
      {data && (
        <Pagination current={page} total={data.total} pageSize={PAGE_SIZE} pageCount={data.pageCount} onChange={setPage} />
      )}
    </View>
  );

  return (
    <View style={styles.fill}>
      <ExploreMap center={center} radiusMi={radiusMi} routes={routes} selectedId={selectedId}
        onSelect={setSelectedId} onMapClick={(p) => { setCenter(p); setPage(0); }} />
      {Platform.OS === 'web' ? <View style={styles.webPanelWrap}>{panel}</View> : <View style={styles.sheet}>{panel}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  webPanelWrap: { position: 'absolute', top: 16, left: 16, bottom: 16, width: 380 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '55%' },
  panel: { flex: 1, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800' },
  list: { flex: 1 },
});
```

- [ ] **Step 4:** In `(tabs)/_layout.tsx`, change the `index` screen `title` to `'Explore'` and `tabBarIcon` name to `'map-outline'`.

- [ ] **Step 5: Verify web**

Run: `hillwise-web` preview. Confirm: Explore tab shows the map backdrop + floating Routes panel listing seeded public routes, pagination works, "Plan New" opens `/plan`. Use `preview_screenshot`.
Expected: panel lists routes; no console errors.

- [ ] **Step 6: Typecheck + commit**

```bash
npx tsc --noEmit && npx jest
git add src/app/\(tabs\)/index.tsx src/app/\(tabs\)/_layout.tsx src/components/explore-map.tsx src/components/explore-map.web.tsx
git commit -m "feat(explore): Explore screen shell — list, pagination, map backdrop"
```

---

## Phase 2 — Interactive map (web)

### Task 2.1: Route overlays, pins, Home marker, radius circle, click-to-center

**Files:**
- Modify: `src/components/explore-map.web.tsx`

**Interfaces:**
- Consumes: `ExploreMapProps` (Task 1.4), `mapbox-gl`, route `geometry.coordinates`.
- Produces: interactive web map with overlays; calls `onMapClick(lngLat)` on map click and `onSelect(id)` on route/pin click.

- [ ] **Step 1:** Extend the web map's `useEffect`:
  - Add a GeoJSON source + line layer per visible route (or one FeatureCollection keyed by route id); selected route renders thicker / accent color.
  - Add a circle marker pin at each route's `originLng/originLat`; clicking a pin calls `onSelect(route.id)`.
  - Add a distinct "Home" marker at `center`.
  - Add a `radiusMi` circle (a GeoJSON polygon approximating the circle, or a `circle-radius` styled point with zoom math — a polygon is simplest and exact; generate 64 points via destination-point math).
  - `map.on('click', (e) => onMapClick({ lng: e.lngLat.lng, lat: e.lngLat.lat }))`. Pin clicks must `stopPropagation` so a pin click does not also set center.
  - On `routes`/`selectedId`/`center` change, update sources (don't recreate the map).

- [ ] **Step 2: Verify web** in `hillwise-web`: routes draw as lines, pins appear, clicking the map recenters and refetches, clicking a pin highlights the matching card (selection state). Screenshot.

- [ ] **Step 3:** Add reciprocal highlight in `(tabs)/index.tsx`: when a card is hovered/pressed, `setSelectedId(r.id)` so the map highlights it (wire `onHoverIn`/`onPress` on `ExploreRouteCard` via an optional `onHover` prop — add the prop in this task).

- [ ] **Step 4: Commit**

```bash
git add src/components/explore-map.web.tsx src/components/explore-route-card.tsx src/app/\(tabs\)/index.tsx
git commit -m "feat(explore): interactive web map — overlays, pins, radius, click-to-center"
```

> Native interactive map intentionally NOT implemented (static fallback per spec). No task.

---

## Phase 3 — Filter chips

### Task 3.1: Filter chip bar + dropdowns

**Files:**
- Create: `src/components/filter-chips.tsx`
- Modify: `src/app/(tabs)/index.tsx` (render chips, lift `filters` + `radiusMi` to editable state)

**Interfaces:**
- Consumes: `ExploreFilters`, `Vehicle`, `Difficulty`.
- Produces: `<FilterChips radiusMi filters onChange={(next: { radiusMi: number; filters: ExploreFilters }) => void} onPlanNew={() => void} />`.

- [ ] **Step 1:** Build a horizontal chip row: `within {radiusMi} mi`, `Distance/Duration`, `Difficulty`, `Type`, `Elevation`, `Surface`, and a trailing `+ Plan New` chip. Each non-PlanNew chip toggles a small dropdown (web: absolutely-positioned popover; mobile: a `Modal` sheet). Wire each control to mutate a draft and call `onChange`:
  - `within X mi`: radius stepper/slider (5–50).
  - `Difficulty`: multi-select Easy/Moderate/Hard → `filters.difficulty`.
  - `Type`: multi-select bike/ebike/scooter/walk → `filters.vehicle`.
  - `Distance/Duration`: min/max distance (mi) → `filters.minDistanceMi/maxDistanceMi`.
  - `Elevation`: min/max ascent (ft) → `filters.minAscentFt/maxAscentFt`.
  - `Surface`: multi-select paved/gravel/mixed → `filters.surface`.
  - `+ Plan New` → `onPlanNew()`.
  An active chip (non-empty filter) shows the accent color.

- [ ] **Step 2:** In `(tabs)/index.tsx`, make `radiusMi` and `filters` stateful, render `<FilterChips>` across the top (web: above/over the map top bar; mobile: a horizontal `ScrollView` under the header). Changing any filter resets `page` to 0. The existing query key already includes `filters`/`radiusMi`, so it refetches automatically.

- [ ] **Step 3: Verify web**: each chip opens, selecting a difficulty narrows the list + map, radius change grows/shrinks the circle. Screenshot.

- [ ] **Step 4: Commit**

```bash
git add src/components/filter-chips.tsx src/app/\(tabs\)/index.tsx
git commit -m "feat(explore): filter chip bar (radius, difficulty, type, distance, elevation, surface)"
```

---

## Phase 4 — Collections + chrome

### Task 4.1: Collections carousel

**Files:**
- Create: `src/components/collections-carousel.tsx`
- Modify: `src/app/(tabs)/index.tsx` (fetch + render under the route list)

**Interfaces:**
- Consumes: `listCollectionsNearby` (Task 0.3), `Collection`.
- Produces: `<CollectionsCarousel items={Collection[]} />`.

- [ ] **Step 1:** Horizontal `ScrollView` of collection cards (cover image via `coverUrl`, title overlay). Web adds left/right arrow buttons that scroll by one card width (`scrollViewRef.current.scrollTo`). Header "Collections nearby" with the arrow buttons aligned right (match the screenshot).

- [ ] **Step 2:** In `(tabs)/index.tsx`, add `useQuery(['collections', center], () => listCollectionsNearby(center))` and render `<CollectionsCarousel items={collections ?? []} />` beneath the route list inside the panel.

- [ ] **Step 3: Verify web**: "Collections nearby" row shows the 3 seeded collections with covers + working arrows. Screenshot.

- [ ] **Step 4: Commit**

```bash
git add src/components/collections-carousel.tsx src/app/\(tabs\)/index.tsx
git commit -m "feat(explore): collections-nearby carousel"
```

---

### Task 4.2: Map chrome — Layers/basemap switch, USGS tooltip, map tip

**Files:**
- Modify: `src/components/explore-map.web.tsx`
- Modify: `src/app/(tabs)/index.tsx` (map tip toast)

**Interfaces:**
- Consumes: existing web map instance.
- Produces: a Layers button (bottom-left) that cycles basemap styles; a one-time "Try the new USGS Map!" tooltip; a "Tip: tap on the map…" hint.

- [ ] **Step 1:** Add a floating Layers button over the web map (bottom-left). Clicking cycles `mapbox/outdoors-v12` → `mapbox/satellite-streets-v12` → a USGS raster style (add a raster source `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}` as a raster layer). Use `map.setStyle` for the mapbox styles; for USGS, swap to a minimal style object with the raster source. Show the "Try the new USGS Map!" callout next to the button on first mount (dismiss on click).

- [ ] **Step 2:** Add a dismissible "Tip: Tap on the map to see routes starting from that location." banner near the bottom of the map (web + mobile), shown until the first `onMapClick`.

- [ ] **Step 3: Verify web**: Layers button cycles basemaps incl. USGS; tooltip + tip appear and dismiss. Screenshot the final screen next to the reference.

- [ ] **Step 4: Commit**

```bash
git add src/components/explore-map.web.tsx src/app/\(tabs\)/index.tsx
git commit -m "feat(explore): map chrome — layers/USGS basemap switch + map tip"
```

---

## Final verification

- [ ] `npx tsc --noEmit` clean.
- [ ] `npx jest` — full suite green (153 existing + new difficulty/explore/page-window/explore-route-card tests).
- [ ] `hillwise-web` preview: Explore tab matches the reference screenshot (panel, chips, pagination, collections, interactive map, layers). Capture `preview_screenshot` into `../../Artifacts/`.
- [ ] Roadmap + `knowledge/` updated via `/wrap` at session end.

## Self-review notes (resolved)

- **Spec coverage:** data columns + difficulty + collections (0.1–0.3), shell/list/pagination/move-planner (1.1–1.4), interactive map (2.1), filter chips incl. all 6 chips (3.1), collections carousel + layers/USGS/tip chrome (4.1–4.2). All spec sections mapped.
- **Type consistency:** `ExploreRoute`, `ExploreFilters`, `Collection`, `ExploreMapProps`, `Difficulty`, `pageWindow`, `difficultyFromMetrics`, `listPublicRoutes`, `listCollectionsNearby` used identically across tasks.
- **Native:** interactive map deliberately omitted (static fallback) — flagged, not a gap.
- **Verify-before-commit:** each phase ends with tsc + jest + web preview.
