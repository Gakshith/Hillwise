# Invite-to-Ride Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public `/join/<rideId>` teaser page (no login required) so ride Share links land for invitees; Share switches to the invite URL.

**Architecture:** Security-definer RPC `ride_invite_view` exposes teaser-only fields for any ride id (link possession = ride-UUID possession); `lib/invites.ts` maps it; a `join/[rideId]` screen outside `Stack.Protected` renders the teaser with a session-aware CTA; `shareRide()` points at `/join/`.

**Tech Stack:** Expo Router + TypeScript, Supabase (Postgres RPC), jest.

## Global Constraints

- Node ≥ 22. Code only in `Git/Hillwise/`. Never commit on red `tsc`; gate `npm run typecheck` AND `npm test` before every commit.
- Migrations applied to live project `rsjchyjyhxbpssfzobzf` via Supabase Management API `curl` + `$SUPABASE_ACCESS_TOKEN` (or supabase MCP `apply_migration`); additive only; regen types after.
- RPC exposes TEASER FIELDS ONLY — no roster, no chat, no meet coordinates (label only).
- The join screen MUST be registered outside `Stack.Protected` in `src/app/_layout.tsx` (alongside privacy/terms) so it renders logged-out.
- Host name fallback chain inside the RPC: `full_name` → `username` → `'A rider'`.
- Data-access tests mock `@/lib/supabase`. Test command: `npm test`. Typecheck: `npm run typecheck`.
- `rides.going_count` is a maintained column — use it, don't re-count members.
- Ride `route` jsonb stores camelCase keys: extract `(r.route->>'distanceM')::float`, `(r.route->>'ascentM')::float`.

---

## File Structure

- `supabase/migrations/0024_ride_invite.sql` — teaser RPC (Task 1).
- `src/lib/invites.ts` + `src/lib/__tests__/invites.test.ts` — typed client (Task 2).
- `src/app/join/[rideId].tsx` + `src/app/_layout.tsx` registration (Task 3).
- `src/components/ride-actions.tsx` — share URL switch (Task 4, includes browser verify).

---

### Task 1: Migration `0024` — `ride_invite_view` RPC

**Files:**
- Create: `supabase/migrations/0024_ride_invite.sql`
- Regen: `src/lib/database.types.ts`

**Interfaces:**
- Produces RPC `ride_invite_view(p_ride uuid)` returning:
  `title text, start_at timestamptz, end_at timestamptz, meet_label text, vehicle text, status text, going_count int, capacity int, host_name text, host_avatar text, distance_m double precision, ascent_m double precision`

- [ ] **Step 1: Write the migration**

```sql
-- 0024: public teaser for invite links. Possessing the link = possessing the
-- ride UUID (128-bit), so this exposes teaser fields for ANY ride id — but
-- teaser fields only: no roster, no chat, no meet coordinates (label only).

create or replace function public.ride_invite_view(p_ride uuid)
returns table (
  title text, start_at timestamptz, end_at timestamptz, meet_label text,
  vehicle text, status text, going_count int, capacity int,
  host_name text, host_avatar text,
  distance_m double precision, ascent_m double precision
)
language sql stable security definer set search_path to '' as $$
  select
    r.title, r.start_at, r.end_at, r.meet_label,
    r.vehicle, r.status, r.going_count, r.capacity,
    coalesce(p.full_name, p.username, 'A rider') as host_name,
    p.avatar_url as host_avatar,
    (r.route->>'distanceM')::double precision as distance_m,
    (r.route->>'ascentM')::double precision as ascent_m
  from public.rides r
  left join public.profiles p on p.id = r.host_id
  where r.id = p_ride;
$$;
grant execute on function public.ride_invite_view(uuid) to anon, authenticated;
```

- [ ] **Step 2: Apply to the live project**

Supabase MCP `apply_migration` (name `0024_ride_invite`) with the SQL above, OR:
```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0024_ride_invite.sql)"
```
Expected: JSON success, no `"error"`.

- [ ] **Step 3: Smoke-test the RPC against a live ride**

```bash
curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data '{"query":"select * from public.ride_invite_view((select id from public.rides limit 1));"}'
```
Expected: one row with title/host_name populated. Also confirm empty result for a random uuid:
`select count(*) from public.ride_invite_view(gen_random_uuid());` → `0`.

- [ ] **Step 4: Regen types + typecheck**

Regen `src/lib/database.types.ts` via the Management API typescript endpoint (same as prior migrations). Run: `npm run typecheck` → PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0024_ride_invite.sql src/lib/database.types.ts
git commit -m "feat(invite): ride_invite_view teaser RPC (0024)"
```

---

### Task 2: `lib/invites.ts`

**Files:**
- Create: `src/lib/invites.ts`
- Test: `src/lib/__tests__/invites.test.ts`

**Interfaces:**
- Consumes: `supabase.rpc('ride_invite_view', { p_ride })`.
- Produces:
  - `type InviteRide = { title: string; startAt: string; endAt: string | null; meetLabel: string; vehicle: string; status: string; goingCount: number; capacity: number | null; hostName: string; hostAvatar: string | null; distanceM: number | null; ascentM: number | null }`
  - `getInviteRide(rideId: string): Promise<InviteRide | null>`

- [ ] **Step 1: Write the failing test**

```typescript
jest.mock('@/lib/supabase', () => {
  const rpc = jest.fn().mockResolvedValue({
    data: [{
      title: 'Sat Coffee Loop', start_at: '2026-07-11T15:00:00Z', end_at: null,
      meet_label: 'Ferry Building', vehicle: 'bike', status: 'open',
      going_count: 4, capacity: 8, host_name: 'Ada', host_avatar: null,
      distance_m: 32186, ascent_m: 400,
    }],
    error: null,
  });
  return { supabase: { rpc }, __mocks: { rpc } };
});

import { getInviteRide } from '@/lib/invites';

test('maps the RPC row to InviteRide', async () => {
  const r = await getInviteRide('ride-1');
  const { __mocks } = require('@/lib/supabase');
  expect(__mocks.rpc).toHaveBeenCalledWith('ride_invite_view', { p_ride: 'ride-1' });
  expect(r).toEqual({
    title: 'Sat Coffee Loop', startAt: '2026-07-11T15:00:00Z', endAt: null,
    meetLabel: 'Ferry Building', vehicle: 'bike', status: 'open',
    goingCount: 4, capacity: 8, hostName: 'Ada', hostAvatar: null,
    distanceM: 32186, ascentM: 400,
  });
});

test('returns null when the ride does not exist', async () => {
  const { __mocks } = require('@/lib/supabase');
  __mocks.rpc.mockResolvedValueOnce({ data: [], error: null });
  expect(await getInviteRide('nope')).toBeNull();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest invites`
Expected: FAIL — `Cannot find module '@/lib/invites'`.

- [ ] **Step 3: Implement**

```typescript
// Public invite teaser client — wraps the anon-safe ride_invite_view RPC.
import { supabase } from '@/lib/supabase';

export type InviteRide = {
  title: string; startAt: string; endAt: string | null; meetLabel: string;
  vehicle: string; status: string; goingCount: number; capacity: number | null;
  hostName: string; hostAvatar: string | null;
  distanceM: number | null; ascentM: number | null;
};

type Row = {
  title: string; start_at: string; end_at: string | null; meet_label: string;
  vehicle: string; status: string; going_count: number; capacity: number | null;
  host_name: string; host_avatar: string | null;
  distance_m: number | null; ascent_m: number | null;
};

export async function getInviteRide(rideId: string): Promise<InviteRide | null> {
  const { data, error } = await supabase.rpc('ride_invite_view', { p_ride: rideId });
  if (error) throw error;
  const r = (data as Row[])[0];
  if (!r) return null;
  return {
    title: r.title, startAt: r.start_at, endAt: r.end_at, meetLabel: r.meet_label,
    vehicle: r.vehicle, status: r.status, goingCount: r.going_count, capacity: r.capacity,
    hostName: r.host_name, hostAvatar: r.host_avatar,
    distanceM: r.distance_m, ascentM: r.ascent_m,
  };
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest invites`
Expected: PASS (2 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck && git add src/lib/invites.ts src/lib/__tests__/invites.test.ts && \
git commit -m "feat(invite): getInviteRide teaser client"
```

---

### Task 3: `/join/[rideId]` screen + layout registration

**Files:**
- Create: `src/app/join/[rideId].tsx`
- Modify: `src/app/_layout.tsx` — register OUTSIDE `Stack.Protected`, next to the privacy/terms screens:

```tsx
{/* Invite teaser — reachable logged-out, like the legal screens. */}
<Stack.Screen name="join/[rideId]" options={{ headerShown: false }} />
```

**Interfaces:**
- Consumes: `getInviteRide` (Task 2), `useAuth` from `@/lib/auth`, `formatStartAt` from `@/lib/ride-state`, `useTheme`, `Avatar` from `@/components/ui/avatar`, `Button` from `@/components/ui/button`, `metersToMiles`/`metersToFeet` from `@/lib/units`, `router` from expo-router.

- [ ] **Step 1: Implement the screen**

```tsx
// Public invite teaser: renders a ride summary without auth. CTA depends on
// session: signed-out -> sign-in; signed-in -> open the real ride screen.
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getInviteRide } from '@/lib/invites';
import { formatStartAt } from '@/lib/ride-state';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function JoinRide() {
  const colors = useTheme();
  const { rideId } = useLocalSearchParams<{ rideId: string }>();
  const { session } = useAuth();

  const { data: ride, isLoading } = useQuery({
    queryKey: ['invite', rideId],
    queryFn: () => getInviteRide(rideId),
    enabled: !!rideId,
  });

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!ride) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.brand, { color: colors.accent }]}>HILLWISE</Text>
        <Text style={[styles.title, { color: colors.text }]}>Ride unavailable</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          This ride may have been removed, or the link is wrong.
        </Text>
      </View>
    );
  }

  const spots =
    ride.capacity === null ? null : Math.max(0, ride.capacity - ride.goingCount);

  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <Text style={[styles.brand, { color: colors.accent }]}>HILLWISE</Text>
      <Text style={[styles.invite, { color: colors.textSecondary }]}>
        You&apos;re invited to a group ride
      </Text>
      <View style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{ride.title}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>Meet: {ride.meetLabel}</Text>
        <View style={styles.hostRow}>
          <Avatar url={ride.hostAvatar ?? undefined} name={ride.hostName} size={28} />
          <Text style={[styles.sub, { color: colors.textSecondary }]}>Hosted by {ride.hostName}</Text>
        </View>
        {ride.distanceM !== null && (
          <Text style={[styles.stats, { color: colors.text }]}>
            {metersToMiles(ride.distanceM).toFixed(1)} mi
            {ride.ascentM !== null ? ` · ↗ ${Math.round(metersToFeet(ride.ascentM))} ft` : ''}
          </Text>
        )}
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          {ride.goingCount} going{spots !== null ? ` · ${spots} spots left` : ''}
        </Text>
        {ride.status !== 'open' && (
          <Text style={[styles.sub, { color: colors.accent }]}>
            This ride is {ride.status}.
          </Text>
        )}
      </View>
      {session ? (
        <Button title="Open ride" onPress={() => router.replace(`/ride/${rideId}`)} />
      ) : (
        <Button title="Sign in to join" onPress={() => router.replace('/')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  brand: { fontSize: 18, fontWeight: '900', letterSpacing: 4 },
  invite: { fontSize: 14, marginBottom: Spacing.sm },
  card: { width: '100%', maxWidth: 420, borderWidth: 1, borderRadius: 16, padding: Spacing.lg, gap: 6, marginBottom: Spacing.md },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 14 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  stats: { fontSize: 16, fontWeight: '700', marginTop: 4 },
});
```

Adjust `Button` props to the actual `@/components/ui/button` API (read it first — if it takes children instead of `title`, follow the house API). Signed-out CTA routes to `/` (the auth gate lands them on sign-in); signed-in routes to the ride.

- [ ] **Step 2: Register in `_layout.tsx`**

Add the `<Stack.Screen name="join/[rideId]" options={{ headerShown: false }} />` line OUTSIDE both `Stack.Protected` blocks, next to the privacy/terms registrations.

- [ ] **Step 3: Typecheck + full suite**

Run: `npm run typecheck && npm test`
Expected: both pass (206 = 204 + 2 invites tests). If router types complain about the new route, run `npx expo start --web --port 8097` once briefly to regen `.expo/types/router.d.ts`, kill it, re-run typecheck.

- [ ] **Step 4: Commit**

```bash
git add src/app/join src/app/_layout.tsx && git commit -m "feat(invite): public /join/[rideId] teaser screen"
```

---

### Task 4: Share → invite URL + browser verify

**Files:**
- Modify: `src/components/ride-actions.tsx` — in `shareRide()`, change `Linking.createURL(`/ride/${rideId}`)` to `Linking.createURL(`/join/${rideId}`)`.

- [ ] **Step 1: Make the one-line change**

```typescript
const url = Linking.createURL(`/join/${rideId}`);
```

- [ ] **Step 2: Typecheck + full suite**

Run: `npm run typecheck && npm test`
Expected: pass (206).

- [ ] **Step 3: Browser verify (NO login needed — fully verifiable)**

Start the web dev server. Logged OUT (fresh/incognito context):
1. `/join/<id-of-a-seeded-public-ride>` → teaser renders (title, date, host, stats, going/spots, "Sign in to join").
2. `/join/<random-uuid>` → "Ride unavailable".
3. (If an unlisted ride exists) `/join/<unlisted-id>` → teaser renders too.
Get a real ride id: `select id, title, visibility from public.rides limit 5;` via the Management API.
Screenshots → `projects/Hillwise/Artifacts/`.

- [ ] **Step 4: Commit**

```bash
git add src/components/ride-actions.tsx && git commit -m "feat(invite): ride share links point at the public /join teaser"
```

---

## Final verification

- [ ] `npm run typecheck` clean; `npm test` green (~206).
- [ ] Browser evidence in `Artifacts/`: teaser (logged-out), unavailable state.
- [ ] Update `Plans/ROADMAP.md`: feature 2 shipped; return-to-ride-after-signin queued as follow-up; leaderboard digest next.
