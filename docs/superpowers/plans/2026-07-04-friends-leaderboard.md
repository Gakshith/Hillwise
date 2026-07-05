# Weekly Friends Leaderboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An in-app weekly leaderboard ranking the signed-in rider + everyone they follow by this week's distance, reachable from the account menu.

**Architecture:** Security-invoker RPC `friends_leaderboard(start,end)` aggregates `completed_rides` over `{me} ∪ {who I follow}`; pure `leaderboard-core.ts` handles week math + ranking; a `leaderboard.ts` client maps rows; a `/leaderboard` screen renders ranked rows with week nav; an account-menu item links in.

**Tech Stack:** Expo Router + TypeScript, Supabase (Postgres RPC), jest.

## Global Constraints

- Node ≥ 22. Code only in `Git/Hillwise/`. Never commit on red `tsc`; gate `npm run typecheck` AND `npm test` before every commit.
- Migrations applied to live project `rsjchyjyhxbpssfzobzf` via Supabase Management API `curl` + `$SUPABASE_ACCESS_TOKEN` (or supabase MCP `apply_migration`); additive only; regen types after.
- RPC is **security invoker** (NOT definer) — `completed_rides` is public-read; normal RLS is correct here.
- Week boundary: Monday 00:00 **local**. Rank client-side (dense rank, tie by name). Name fallback in SQL: `coalesce(full_name, username, 'A rider')`.
- Pure logic in dependency-free `*-core.ts` (no `@/lib/supabase`/expo imports). Data-access tests mock `@/lib/supabase`.
- Test command: `npm test`. Typecheck: `npm run typecheck`.
- `follows` columns: `follower_id`, `following_id`. `completed_rides`: `user_id, distance_m, ascent_m, started_at`. `profiles`: `id, full_name, username, avatar_url`.

---

## File Structure

- `supabase/migrations/0025_friends_leaderboard.sql` — RPC (Task 1).
- `src/lib/leaderboard-core.ts` + test — pure week math + ranking (Task 2).
- `src/lib/leaderboard.ts` + test — RPC client (Task 3).
- `src/app/leaderboard.tsx`, `src/app/_layout.tsx`, `src/components/account-menu.tsx` — screen + wiring (Task 4).

---

### Task 1: Migration `0025` — `friends_leaderboard` RPC

**Files:**
- Create: `supabase/migrations/0025_friends_leaderboard.sql`
- Regen: `src/lib/database.types.ts`

**Interfaces:**
- Produces RPC `friends_leaderboard(p_start timestamptz, p_end timestamptz)` returning
  `user_id uuid, name text, avatar_url text, distance_m double precision, ascent_m double precision, rides int`.

- [ ] **Step 1: Write the migration**

```sql
-- 0025: weekly friends leaderboard. Security INVOKER — completed_rides is
-- public-read, so normal RLS applies and no definer escalation is needed.
-- Aggregates the caller + everyone the caller follows over [p_start, p_end).

create or replace function public.friends_leaderboard(p_start timestamptz, p_end timestamptz)
returns table (
  user_id uuid, name text, avatar_url text,
  distance_m double precision, ascent_m double precision, rides int
)
language sql stable security invoker set search_path to public as $$
  with cohort as (
    select auth.uid() as uid
    union
    select following_id from public.follows where follower_id = auth.uid()
  )
  select
    cr.user_id,
    coalesce(p.full_name, p.username, 'A rider') as name,
    p.avatar_url,
    sum(cr.distance_m)::double precision as distance_m,
    sum(cr.ascent_m)::double precision as ascent_m,
    count(*)::int as rides
  from public.completed_rides cr
  join cohort c on c.uid = cr.user_id
  left join public.profiles p on p.id = cr.user_id
  where cr.started_at >= p_start and cr.started_at < p_end
  group by cr.user_id, p.full_name, p.username, p.avatar_url;
$$;
grant execute on function public.friends_leaderboard(timestamptz, timestamptz) to authenticated;
```

- [ ] **Step 2: Apply to the live project**

Supabase MCP `apply_migration` (name `0025_friends_leaderboard`), OR:
```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0025_friends_leaderboard.sql)"
```
Expected: JSON success, no `"error"`.

- [ ] **Step 3: Smoke-test the function exists (definition-level; anon has no auth.uid())**

```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data '{"query":"select proname, prosecdef from pg_proc where proname = '"'"'friends_leaderboard'"'"';"}'
```
Expected: one row, `prosecdef = false` (invoker). (Row output is empty when called without a JWT — that is correct; real data returns under an authenticated session.)

- [ ] **Step 4: Regen types + typecheck**

Regen `src/lib/database.types.ts` via the Management API typescript endpoint. Run: `npm run typecheck` → PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0025_friends_leaderboard.sql src/lib/database.types.ts
git commit -m "feat(leaderboard): friends_leaderboard weekly RPC (0025)"
```

---

### Task 2: `leaderboard-core.ts` — pure week math + ranking

**Files:**
- Create: `src/lib/leaderboard-core.ts`
- Test: `src/lib/__tests__/leaderboard-core.test.ts`

**Interfaces:**
- Produces:
  - `type LeaderRow = { userId: string; name: string; avatarUrl: string | null; distanceM: number; ascentM: number; rides: number }`
  - `type RankedRider = LeaderRow & { rank: number }`
  - `startOfWeek(now: Date): Date` (Monday 00:00 local)
  - `addWeeks(d: Date, n: number): Date`
  - `weekLabel(weekStart: Date, now: Date): string`
  - `rankRiders(rows: LeaderRow[]): RankedRider[]`
  - `gapToLeaderM(ranked: RankedRider[], userId: string): number | null`

- [ ] **Step 1: Write the failing test**

```typescript
import {
  startOfWeek, addWeeks, weekLabel, rankRiders, gapToLeaderM,
  type LeaderRow,
} from '@/lib/leaderboard-core';

const row = (userId: string, name: string, distanceM: number): LeaderRow => ({
  userId, name, avatarUrl: null, distanceM, ascentM: 0, rides: 1,
});

test('startOfWeek returns Monday 00:00 local', () => {
  // 2026-07-04 is a Saturday; its week starts Mon 2026-06-29.
  const mon = startOfWeek(new Date(2026, 6, 4, 15, 30));
  expect(mon.getFullYear()).toBe(2026);
  expect(mon.getMonth()).toBe(5); // June
  expect(mon.getDate()).toBe(29);
  expect(mon.getHours()).toBe(0);
  expect(mon.getMinutes()).toBe(0);
});

test('startOfWeek treats Sunday as the end of the current week (prev Monday)', () => {
  // 2026-07-05 is a Sunday; week still starts Mon 2026-06-29.
  const mon = startOfWeek(new Date(2026, 6, 5, 10, 0));
  expect(mon.getDate()).toBe(29);
  expect(mon.getMonth()).toBe(5);
});

test('addWeeks shifts by 7-day multiples', () => {
  const base = new Date(2026, 5, 29);
  expect(addWeeks(base, -1).getDate()).toBe(22);
  expect(addWeeks(base, 1).getDate()).toBe(6); // July 6
});

test('weekLabel says "This week" for the week containing now', () => {
  const now = new Date(2026, 6, 1, 12, 0);
  expect(weekLabel(startOfWeek(now), now)).toBe('This week');
});

test('weekLabel gives a dated range for other weeks', () => {
  const now = new Date(2026, 6, 1, 12, 0);
  const prev = addWeeks(startOfWeek(now), -1);
  expect(weekLabel(prev, now)).toMatch(/Jun 22.*Jun 28/);
});

test('rankRiders sorts by distance desc with dense-rank ties by name', () => {
  const ranked = rankRiders([
    row('a', 'Ada', 1000),
    row('b', 'Bea', 3000),
    row('c', 'Cy', 3000),
    row('d', 'Dee', 500),
  ]);
  expect(ranked.map((r) => [r.name, r.rank])).toEqual([
    ['Bea', 1], ['Cy', 1], ['Ada', 2], ['Dee', 3],
  ]);
});

test('gapToLeaderM is 0 for the leader, positive behind, null if absent', () => {
  const ranked = rankRiders([row('a', 'Ada', 1000), row('b', 'Bea', 3000)]);
  expect(gapToLeaderM(ranked, 'b')).toBe(0);
  expect(gapToLeaderM(ranked, 'a')).toBe(2000);
  expect(gapToLeaderM(ranked, 'z')).toBeNull();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest leaderboard-core`
Expected: FAIL — `Cannot find module '@/lib/leaderboard-core'`.

- [ ] **Step 3: Implement**

```typescript
// Pure leaderboard math: local week boundaries, labels, dense ranking, gaps.
// Dependency-free so jest runs it without mocking supabase.

export type LeaderRow = {
  userId: string; name: string; avatarUrl: string | null;
  distanceM: number; ascentM: number; rides: number;
};
export type RankedRider = LeaderRow & { rank: number };

export function startOfWeek(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = d.getDay(); // 0=Sun..6=Sat
  const backToMonday = (dow + 6) % 7; // Mon->0, Sun->6
  d.setDate(d.getDate() - backToMonday);
  return d;
}

export function addWeeks(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n * 7);
  return out;
}

function shortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function weekLabel(weekStart: Date, now: Date): string {
  if (startOfWeek(now).getTime() === weekStart.getTime()) return 'This week';
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);
  return `${shortDate(weekStart)} – ${shortDate(end)}`;
}

export function rankRiders(rows: LeaderRow[]): RankedRider[] {
  const sorted = [...rows].sort(
    (a, b) => b.distanceM - a.distanceM || a.name.localeCompare(b.name),
  );
  let rank = 0;
  let prevDist = Infinity;
  return sorted.map((r) => {
    if (r.distanceM < prevDist) { rank += 1; prevDist = r.distanceM; }
    return { ...r, rank };
  });
}

export function gapToLeaderM(ranked: RankedRider[], userId: string): number | null {
  if (ranked.length === 0) return null;
  const me = ranked.find((r) => r.userId === userId);
  if (!me) return null;
  return ranked[0].distanceM - me.distanceM;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest leaderboard-core`
Expected: PASS (7 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck && git add src/lib/leaderboard-core.ts src/lib/__tests__/leaderboard-core.test.ts && \
git commit -m "feat(leaderboard): pure week-math + ranking core"
```

---

### Task 3: `leaderboard.ts` client

**Files:**
- Create: `src/lib/leaderboard.ts`
- Test: `src/lib/__tests__/leaderboard.test.ts`

**Interfaces:**
- Consumes: `supabase.rpc('friends_leaderboard', { p_start, p_end })`; `addWeeks` from `@/lib/leaderboard-core`; `LeaderRow` type.
- Produces: `getFriendsLeaderboard(weekStart: Date): Promise<LeaderRow[]>`.

- [ ] **Step 1: Write the failing test**

```typescript
jest.mock('@/lib/supabase', () => {
  const rpc = jest.fn().mockResolvedValue({
    data: [
      { user_id: 'u1', name: 'Ada', avatar_url: null, distance_m: 32186, ascent_m: 400, rides: 3 },
    ],
    error: null,
  });
  return { supabase: { rpc }, __mocks: { rpc } };
});

import { getFriendsLeaderboard } from '@/lib/leaderboard';

test('calls the RPC with a 7-day window and maps rows', async () => {
  const weekStart = new Date(2026, 5, 29); // Mon Jun 29 local
  const rows = await getFriendsLeaderboard(weekStart);
  const { __mocks } = require('@/lib/supabase');
  const args = __mocks.rpc.mock.calls[0];
  expect(args[0]).toBe('friends_leaderboard');
  expect(args[1].p_start).toBe(weekStart.toISOString());
  expect(args[1].p_end).toBe(new Date(2026, 6, 6).toISOString()); // +7 days
  expect(rows).toEqual([
    { userId: 'u1', name: 'Ada', avatarUrl: null, distanceM: 32186, ascentM: 400, rides: 3 },
  ]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest leaderboard.test`
Expected: FAIL — `Cannot find module '@/lib/leaderboard'`.

- [ ] **Step 3: Implement**

```typescript
// Weekly friends leaderboard data access — wraps the friends_leaderboard RPC.
import { supabase } from '@/lib/supabase';
import { addWeeks, type LeaderRow } from '@/lib/leaderboard-core';

type Row = {
  user_id: string; name: string; avatar_url: string | null;
  distance_m: number; ascent_m: number; rides: number;
};

export async function getFriendsLeaderboard(weekStart: Date): Promise<LeaderRow[]> {
  const p_start = weekStart.toISOString();
  const p_end = addWeeks(weekStart, 1).toISOString();
  const { data, error } = await supabase.rpc('friends_leaderboard', { p_start, p_end });
  if (error) throw error;
  return (data as Row[]).map((r) => ({
    userId: r.user_id, name: r.name, avatarUrl: r.avatar_url,
    distanceM: r.distance_m, ascentM: r.ascent_m, rides: r.rides,
  }));
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest leaderboard.test`
Expected: PASS (1 test).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck && git add src/lib/leaderboard.ts src/lib/__tests__/leaderboard.test.ts && \
git commit -m "feat(leaderboard): getFriendsLeaderboard client"
```

---

### Task 4: `/leaderboard` screen + account-menu entry

**Files:**
- Create: `src/app/leaderboard.tsx`
- Modify: `src/app/_layout.tsx` — register inside `Stack.Protected guard={!!session}` (next to the `stats` line):
  `<Stack.Screen name="leaderboard" options={{ headerShown: true, title: 'Leaderboard' }} />`
- Modify: `src/components/account-menu.tsx` — add an item after "Your stats":
  `{ label: 'Leaderboard', icon: 'podium-outline', href: '/leaderboard' },`

**Interfaces:**
- Consumes: `getFriendsLeaderboard` (Task 3), `startOfWeek`/`addWeeks`/`weekLabel`/`rankRiders` (Task 2), `useAuth`, `useTheme`, `Screen` (`@/components/ui/screen`), `Avatar` (`@/components/ui/avatar`), `metersToMiles`/`metersToFeet` (`@/lib/units`).

- [ ] **Step 1: Implement the screen**

```tsx
// Weekly friends leaderboard: me + everyone I follow, ranked by this week's
// distance, with prev/next week navigation. Data is public-read via the RPC.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getFriendsLeaderboard } from '@/lib/leaderboard';
import {
  addWeeks, rankRiders, startOfWeek, weekLabel, type RankedRider,
} from '@/lib/leaderboard-core';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function Leaderboard() {
  const colors = useTheme();
  const { session } = useAuth();
  const myId = session?.user?.id;
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  const { data: rows, isLoading } = useQuery({
    queryKey: ['leaderboard', weekStart.toISOString()],
    queryFn: () => getFriendsLeaderboard(weekStart),
  });

  const ranked: RankedRider[] = rankRiders(rows ?? []);

  return (
    <Screen>
      <View style={styles.nav}>
        <Pressable onPress={() => setWeekStart((w) => addWeeks(w, -1))} style={styles.navBtn}>
          <Text style={[styles.navArrow, { color: colors.accent }]}>‹</Text>
        </Pressable>
        <Text style={[styles.weekLabel, { color: colors.text }]}>{weekLabel(weekStart, new Date())}</Text>
        <Pressable onPress={() => setWeekStart((w) => addWeeks(w, 1))} style={styles.navBtn}>
          <Text style={[styles.navArrow, { color: colors.accent }]}>›</Text>
        </Pressable>
      </View>

      {isLoading ? null : ranked.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            No rides logged this week — get out there 🚴
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {ranked.map((r) => {
            const mine = r.userId === myId;
            return (
              <View
                key={r.userId}
                style={[
                  styles.rowItem,
                  { backgroundColor: colors.backgroundElement, borderColor: mine ? colors.accent : colors.border },
                ]}
              >
                <Text style={[styles.rank, { color: colors.textSecondary }]}>{r.rank}</Text>
                <Avatar url={r.avatarUrl} name={r.name} size={36} />
                <View style={styles.rowMain}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                    {r.name}{mine ? ' (you)' : ''}
                  </Text>
                  <Text style={[styles.sub, { color: colors.textSecondary }]}>
                    {Math.round(metersToFeet(r.ascentM)).toLocaleString()} ft · {r.rides} ride{r.rides === 1 ? '' : 's'}
                  </Text>
                </View>
                <Text style={[styles.distance, { color: colors.text }]}>
                  {metersToMiles(r.distanceM).toFixed(1)} mi
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  navBtn: { padding: Spacing.sm },
  navArrow: { fontSize: 28, fontWeight: '800' },
  weekLabel: { fontSize: 16, fontWeight: '700' },
  list: { padding: Spacing.md, gap: Spacing.sm },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderWidth: 1, borderRadius: 12, padding: Spacing.sm },
  rank: { width: 24, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  rowMain: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
  distance: { fontSize: 16, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
```

Read `@/components/ui/screen`, `@/components/ui/avatar`, and `@/constants/theme` first; if `Spacing` lacks `md`/`sm`/`lg` keys, use the actual keys the codebase defines (the stats screen imports the same `Spacing` — mirror it). Adjust `Avatar` props to its real API.

- [ ] **Step 2: Register the route + add the menu item**

Add the `<Stack.Screen name="leaderboard" .../>` line inside `Stack.Protected guard={!!session}` in `_layout.tsx`, and the `{ label: 'Leaderboard', icon: 'podium-outline', href: '/leaderboard' }` item after "Your stats" in `account-menu.tsx` (confirm `podium-outline` is a valid Ionicons glyph; if not, use `podium-outline`→`trophy-outline` or another existing one).

- [ ] **Step 3: Typecheck + full suite**

Run: `npm run typecheck && npm test`
Expected: both pass (baseline 220 + 8 new = 228). If router types complain about the new route, run `npx expo start --web --port 8097` briefly (`CI=1 BROWSER=none`), kill it, re-run typecheck.

- [ ] **Step 4: Commit**

```bash
git add src/app/leaderboard.tsx src/app/_layout.tsx src/components/account-menu.tsx && \
git commit -m "feat(leaderboard): weekly friends leaderboard screen + account-menu entry"
```

---

## Final verification

- [ ] `npm run typecheck` clean; `npm test` green (~228).
- [ ] RPC smoke-tested live (definition + an authenticated call if a session token is available).
- [ ] Browser verify `/leaderboard` (auth-gated — hand click-test to the user if login needed).
- [ ] Update `Plans/ROADMAP.md`: growth feature 3 shipped; all 3 growth features done; push digest queued as follow-up.
