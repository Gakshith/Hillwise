# Group Rides — Slice 1a Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the core group-ride loop — post a ride, discover a feed, open ride detail, join/leave with capacity+waitlist, see the live going-count and a roster of members linking to their public profiles — backed by a race-safe, RLS-secured Supabase schema.

**Architecture:** New `rides` + `ride_members` tables with row-level security and `security definer` RPCs (`join_ride`, `leave_ride`) for atomic, race-free membership. A trigger seeds host membership and maintains a denormalized `going_count`. The app gains a Rides tab (feed), create + detail screens, and a read-only public profile, following the existing thin-screen + pure-logic + react-query pattern. Pure logic (`ride-state.ts`) is TDD'd; the route attached to a ride is an immutable JSON snapshot so every viewer can render it with the grade coloring.

**Tech Stack:** Expo Router + React Native (+ react-native-web), TypeScript, Supabase (Postgres + RLS + RPC), @tanstack/react-query, Jest + @testing-library/react-native.

**Reads before starting:** `docs/superpowers/specs/2026-06-24-group-rides-phase1-design.md`,
`src/lib/supabase.ts`, `src/lib/auth.tsx`, `src/lib/routes.ts` (Supabase access pattern),
`src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/profile.tsx`, `src/components/ui/*`,
`src/components/place-field.tsx`, `src/components/vehicle-picker.tsx`, `src/constants/theme.ts`.

**Dependency order:** Task 1→2 (schema) gate everything. After Task 3 (types), Tasks 4–6
(pure logic), 7–8 (data layer), 9–11 (components) are mutually independent and parallelizable.
Screens (12–15) depend on data layer + components. Task 16 verifies.

---

## Task 1: Write the rides migration

**Files:**
- Create: `supabase/migrations/0005_rides.sql`

This is SQL (no jest). Step 1 writes the file; it is applied in Task 2 after user confirmation.

- [ ] **Step 1: Write the migration**

```sql
-- 0005_rides.sql — Group Rides Phase 1: rides + ride_members, RLS, triggers, RPCs.

create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 2000),
  vehicle text not null check (vehicle in ('bike','ebike','scooter','walk')),
  start_at timestamptz not null,
  meet_label text not null check (char_length(meet_label) between 1 and 200),
  meet_lat double precision not null,
  meet_lng double precision not null,
  join_policy text not null default 'open' check (join_policy in ('open','approval')),
  visibility text not null default 'public' check (visibility in ('public','unlisted')),
  capacity int check (capacity is null or capacity > 0),
  status text not null default 'open' check (status in ('open','cancelled','completed')),
  route jsonb,
  going_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rides_status_start_idx on public.rides (status, start_at);
create index if not exists rides_host_idx on public.rides (host_id);
create index if not exists rides_visibility_start_idx on public.rides (visibility, start_at);

create table if not exists public.ride_members (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('host','member')),
  status text not null check (status in ('going','pending','waitlisted','left','removed','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ride_id, user_id)
);

create index if not exists ride_members_ride_status_idx on public.ride_members (ride_id, status);
create index if not exists ride_members_user_status_idx on public.ride_members (user_id, status);

-- updated_at maintenance
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end; $$;

create trigger rides_set_updated_at before update on public.rides
  for each row execute function public.tg_set_updated_at();
create trigger ride_members_set_updated_at before update on public.ride_members
  for each row execute function public.tg_set_updated_at();

-- denormalized going_count maintenance
create or replace function public.tg_refresh_going_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r_id uuid;
begin
  r_id := coalesce(new.ride_id, old.ride_id);
  update public.rides
     set going_count = (select count(*) from public.ride_members
                          where ride_id = r_id and status = 'going')
   where id = r_id;
  return null;
end; $$;

create trigger ride_members_going_count
  after insert or update or delete on public.ride_members
  for each row execute function public.tg_refresh_going_count();

-- host becomes a 'going' member on ride creation
create or replace function public.tg_add_host_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ride_members (ride_id, user_id, role, status)
  values (new.id, new.host_id, 'host', 'going');
  return new;
end; $$;

create trigger rides_add_host_member after insert on public.rides
  for each row execute function public.tg_add_host_member();

-- recursion-safe membership/visibility helpers (security definer bypasses RLS)
create or replace function public.is_ride_member(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.ride_members m
                   where m.ride_id = p_ride_id and m.user_id = p_uid
                     and m.status in ('going','pending','waitlisted'));
$$;

create or replace function public.is_ride_host(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.rides r where r.id = p_ride_id and r.host_id = p_uid);
$$;

create or replace function public.can_see_ride(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.rides r
     where r.id = p_ride_id
       and (r.visibility = 'public' or r.host_id = p_uid
            or public.is_ride_member(p_ride_id, p_uid))
  );
$$;

-- RLS
alter table public.rides enable row level security;
alter table public.ride_members enable row level security;

create policy rides_select on public.rides for select
  using (visibility = 'public' or public.is_ride_member(id, auth.uid()));
create policy rides_insert on public.rides for insert
  with check (host_id = auth.uid());
create policy rides_update on public.rides for update using (host_id = auth.uid());
create policy rides_delete on public.rides for delete using (host_id = auth.uid());

create policy ride_members_select on public.ride_members for select
  using (
    public.can_see_ride(ride_id, auth.uid())
    and (status = 'going' or user_id = auth.uid()
         or public.is_ride_host(ride_id, auth.uid()))
  );
-- No direct insert/update/delete policies on ride_members: all writes go via RPC.

-- atomic join
create or replace function public.join_ride(p_ride_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ride public.rides;
  v_uid uuid := auth.uid();
  v_existing text;
  v_outcome text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  if v_ride.host_id = v_uid then raise exception 'host already in the ride'; end if;
  if v_ride.status <> 'open' then raise exception 'ride is not open'; end if;
  if v_ride.start_at <= now() then raise exception 'ride has already started'; end if;

  select status into v_existing from public.ride_members
    where ride_id = p_ride_id and user_id = v_uid;
  if v_existing in ('going','pending','waitlisted') then return v_existing; end if;

  if v_ride.join_policy = 'approval' then v_outcome := 'pending';
  elsif v_ride.capacity is null or v_ride.going_count < v_ride.capacity then v_outcome := 'going';
  else v_outcome := 'waitlisted';
  end if;

  insert into public.ride_members (ride_id, user_id, role, status)
  values (p_ride_id, v_uid, 'member', v_outcome)
  on conflict (ride_id, user_id) do update set status = excluded.status, updated_at = now();
  return v_outcome;
end; $$;

-- leave, with oldest-waitlister promotion
create or replace function public.leave_ride(p_ride_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_role text; v_status text; v_ride public.rides; v_promote uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  select role, status into v_role, v_status from public.ride_members
    where ride_id = p_ride_id and user_id = v_uid;
  if not found then return; end if;
  if v_role = 'host' then raise exception 'host cannot leave; cancel or transfer instead'; end if;

  update public.ride_members set status = 'left', updated_at = now()
    where ride_id = p_ride_id and user_id = v_uid;

  if v_status = 'going' and v_ride.capacity is not null then
    select user_id into v_promote from public.ride_members
      where ride_id = p_ride_id and status = 'waitlisted'
      order by created_at asc limit 1;
    if v_promote is not null then
      update public.ride_members set status = 'going', updated_at = now()
        where ride_id = p_ride_id and user_id = v_promote;
    end if;
  end if;
end; $$;

grant execute on function public.join_ride(uuid) to authenticated;
grant execute on function public.leave_ride(uuid) to authenticated;
```

- [ ] **Step 2: Commit the migration file**

```bash
git add supabase/migrations/0005_rides.sql
git commit -m "feat(db): rides + ride_members schema, RLS, triggers, join/leave RPCs"
```

---

## Task 2: Apply migration to Supabase + regenerate types

**Files:**
- Modify: `src/lib/database.types.ts` (regenerated)

> **GATE:** This touches the live cloud Supabase. Show the migration to the user and get an
> explicit "apply it" before proceeding. Do not apply without confirmation.

- [ ] **Step 1: Apply the migration** (after confirmation) using the Supabase MCP
  `apply_migration` tool with name `rides` and the SQL from Task 1 (or `supabase db push`
  if the CLI is linked). Expected: success, two new tables visible via `list_tables`.

- [ ] **Step 2: Regenerate types**

Use the Supabase MCP `generate_typescript_types` tool (or `supabase gen types typescript`)
and overwrite `src/lib/database.types.ts`. Expected: `rides` and `ride_members` appear under
`public.Tables`, and `join_ride` / `leave_ride` under `public.Functions`.

- [ ] **Step 3: Verify + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add src/lib/database.types.ts
git commit -m "feat(db): regenerate database types with rides schema"
```

---

## Task 3: Ride domain types

**Files:**
- Create: `src/lib/ride-types.ts`

- [ ] **Step 1: Write the types**

```ts
import type { ElevationSample, EffortBucket, LngLat, Vehicle } from '@/lib/types';

export type JoinPolicy = 'open' | 'approval';
export type Visibility = 'public' | 'unlisted';
export type RideStatus = 'open' | 'cancelled' | 'completed';
export type MemberStatus =
  | 'going' | 'pending' | 'waitlisted' | 'left' | 'removed' | 'declined';

/** Immutable route snapshot stored on a ride (rides.route jsonb). */
export type RouteSnapshot = {
  vehicle: Vehicle;
  origin: { label: string; lng: number; lat: number };
  dest: { label: string; lng: number; lat: number };
  distanceM: number;
  ascentM: number;
  descentM: number;
  effortBucket: EffortBucket;
  effortScore: number;
  coordinates: LngLat[];
  profile: ElevationSample[];
};

export type Ride = {
  id: string;
  hostId: string;
  title: string;
  description: string | null;
  vehicle: Vehicle;
  startAt: string; // ISO timestamptz
  meetLabel: string;
  meetLat: number;
  meetLng: number;
  joinPolicy: JoinPolicy;
  visibility: Visibility;
  capacity: number | null;
  status: RideStatus;
  route: RouteSnapshot | null;
  goingCount: number;
  createdAt: string;
};

export type RideMember = {
  id: string;
  rideId: string;
  userId: string;
  role: 'host' | 'member';
  status: MemberStatus;
  profile?: { username: string | null; fullName: string | null; avatarUrl: string | null };
};

/** Derived display state for a ride. */
export type RideDisplayState = 'upcoming' | 'full' | 'cancelled' | 'completed';
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add src/lib/ride-types.ts
git commit -m "feat(rides): ride domain types"
```

---

## Task 4: `ride-state` — derive state + spots left

**Files:**
- Create: `src/lib/ride-state.ts`
- Test: `src/lib/__tests__/ride-state.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { deriveRideState, spotsLeft } from '@/lib/ride-state';
import type { Ride } from '@/lib/ride-types';

const base: Ride = {
  id: 'r1', hostId: 'h', title: 'Morning hills', description: null, vehicle: 'bike',
  startAt: '2999-01-01T08:00:00Z', meetLabel: 'Ferry Building', meetLat: 37.79, meetLng: -122.39,
  joinPolicy: 'open', visibility: 'public', capacity: 5, status: 'open', route: null,
  goingCount: 2, createdAt: '2026-06-01T00:00:00Z',
};
const NOW = new Date('2026-06-24T00:00:00Z');

describe('deriveRideState', () => {
  it('upcoming when open, future, room left', () => {
    expect(deriveRideState(base, NOW)).toBe('upcoming');
  });
  it('full when going_count >= capacity', () => {
    expect(deriveRideState({ ...base, goingCount: 5 }, NOW)).toBe('full');
  });
  it('cancelled status wins', () => {
    expect(deriveRideState({ ...base, status: 'cancelled' }, NOW)).toBe('cancelled');
  });
  it('completed when start time has passed', () => {
    expect(deriveRideState({ ...base, startAt: '2026-06-23T08:00:00Z' }, NOW)).toBe('completed');
  });
});

describe('spotsLeft', () => {
  it('returns remaining spots when capped', () => {
    expect(spotsLeft(base)).toBe(3);
  });
  it('returns null when uncapped', () => {
    expect(spotsLeft({ ...base, capacity: null })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest ride-state`
Expected: FAIL — cannot find module `@/lib/ride-state`.

- [ ] **Step 3: Write minimal implementation**

```ts
// Pure derivations for a ride's display state.
import type { Ride, RideDisplayState } from '@/lib/ride-types';

export function deriveRideState(ride: Ride, now: Date): RideDisplayState {
  if (ride.status === 'cancelled') return 'cancelled';
  if (ride.status === 'completed' || new Date(ride.startAt) <= now) return 'completed';
  if (ride.capacity !== null && ride.goingCount >= ride.capacity) return 'full';
  return 'upcoming';
}

/** Remaining 'going' spots, or null when uncapped. Never negative. */
export function spotsLeft(ride: Ride): number | null {
  if (ride.capacity === null) return null;
  return Math.max(0, ride.capacity - ride.goingCount);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest ride-state`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ride-state.ts src/lib/__tests__/ride-state.test.ts
git commit -m "feat(rides): deriveRideState + spotsLeft"
```

---

## Task 5: `ride-state` — join outcome + canJoin guard

**Files:**
- Modify: `src/lib/ride-state.ts`
- Test: `src/lib/__tests__/ride-state.test.ts`

- [ ] **Step 1: Write the failing test** (append)

```ts
import { joinOutcome, canJoin } from '@/lib/ride-state';
import type { MemberStatus } from '@/lib/ride-types';

describe('joinOutcome (mirrors the join_ride RPC for optimistic UI)', () => {
  it('pending under approval policy regardless of room', () => {
    expect(joinOutcome('approval', 5, 1)).toBe('pending');
  });
  it('going when open and room remains', () => {
    expect(joinOutcome('open', 5, 4)).toBe('going');
  });
  it('going when open and uncapped', () => {
    expect(joinOutcome('open', null, 999)).toBe('going');
  });
  it('waitlisted when open and full', () => {
    expect(joinOutcome('open', 5, 5)).toBe('waitlisted');
  });
});

describe('canJoin', () => {
  it('false when already going/pending/waitlisted', () => {
    (['going', 'pending', 'waitlisted'] as MemberStatus[]).forEach((s) =>
      expect(canJoin({ ...base, status: 'open' }, s, NOW)).toBe(false));
  });
  it('false when ride not upcoming/full', () => {
    expect(canJoin({ ...base, status: 'cancelled' }, null, NOW)).toBe(false);
    expect(canJoin({ ...base, startAt: '2026-06-23T08:00:00Z' }, null, NOW)).toBe(false);
  });
  it('true when no/left/declined membership and ride open', () => {
    expect(canJoin(base, null, NOW)).toBe(true);
    expect(canJoin(base, 'left', NOW)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest ride-state -t joinOutcome`
Expected: FAIL — `joinOutcome` is not a function.

- [ ] **Step 3: Write minimal implementation** (append to `ride-state.ts`)

```ts
import type { JoinPolicy, MemberStatus } from '@/lib/ride-types';

/** Predicts the join_ride RPC result so the UI can update optimistically. */
export function joinOutcome(
  policy: JoinPolicy,
  capacity: number | null,
  goingCount: number,
): 'going' | 'waitlisted' | 'pending' {
  if (policy === 'approval') return 'pending';
  if (capacity === null || goingCount < capacity) return 'going';
  return 'waitlisted';
}

const ACTIVE: MemberStatus[] = ['going', 'pending', 'waitlisted'];

export function canJoin(ride: Ride, membership: MemberStatus | null, now: Date): boolean {
  if (membership && ACTIVE.includes(membership)) return false;
  const state = deriveRideState(ride, now);
  return state === 'upcoming' || state === 'full'; // full => waitlist still allowed
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest ride-state`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ride-state.ts src/lib/__tests__/ride-state.test.ts
git commit -m "feat(rides): joinOutcome + canJoin guard"
```

---

## Task 6: `ride-state` — format start time

**Files:**
- Modify: `src/lib/ride-state.ts`
- Test: `src/lib/__tests__/ride-state.test.ts`

- [ ] **Step 1: Write the failing test** (append)

```ts
import { formatStartAt } from '@/lib/ride-state';

describe('formatStartAt', () => {
  it('formats an ISO timestamp into a readable local date + time', () => {
    const out = formatStartAt('2026-06-27T15:30:00Z');
    expect(typeof out).toBe('string');
    expect(out.length).toBeGreaterThan(0);
    // contains a year and a colon (time), regardless of locale/timezone
    expect(out).toMatch(/2026/);
    expect(out).toMatch(/:/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest ride-state -t formatStartAt`
Expected: FAIL — `formatStartAt` is not a function.

- [ ] **Step 3: Write minimal implementation** (append)

```ts
/** Human-readable local date + time, e.g. "Sat, Jun 27, 2026, 8:30 AM". */
export function formatStartAt(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest ride-state`
Expected: PASS (all ride-state tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/ride-state.ts src/lib/__tests__/ride-state.test.ts
git commit -m "feat(rides): formatStartAt"
```

---

## Task 7: Rides data layer

**Files:**
- Create: `src/lib/rides.ts`

Follow the Supabase access pattern in `src/lib/routes.ts` (row → camelCase mapping, throw on
error). All functions take the shared `supabase` client from `@/lib/supabase`.

- [ ] **Step 1: Implement the data access module**

```ts
import { supabase } from '@/lib/supabase';
import type { Ride, RideMember, RouteSnapshot } from '@/lib/ride-types';
import type { Vehicle } from '@/lib/types';

type RideRow = {
  id: string; host_id: string; title: string; description: string | null; vehicle: string;
  start_at: string; meet_label: string; meet_lat: number; meet_lng: number;
  join_policy: string; visibility: string; capacity: number | null; status: string;
  route: RouteSnapshot | null; going_count: number; created_at: string;
};

function toRide(r: RideRow): Ride {
  return {
    id: r.id, hostId: r.host_id, title: r.title, description: r.description,
    vehicle: r.vehicle as Vehicle, startAt: r.start_at, meetLabel: r.meet_label,
    meetLat: r.meet_lat, meetLng: r.meet_lng, joinPolicy: r.join_policy as Ride['joinPolicy'],
    visibility: r.visibility as Ride['visibility'], capacity: r.capacity,
    status: r.status as Ride['status'], route: r.route, goingCount: r.going_count,
    createdAt: r.created_at,
  };
}

export type RideFilters = { vehicle?: Vehicle; fromDate?: string };

/** Upcoming, public rides (feed). RLS still applies. */
export async function listRides(filters: RideFilters = {}): Promise<Ride[]> {
  let q = supabase
    .from('rides')
    .select('*')
    .eq('status', 'open')
    .gte('start_at', filters.fromDate ?? new Date().toISOString())
    .eq('visibility', 'public')
    .order('start_at', { ascending: true })
    .limit(50);
  if (filters.vehicle) q = q.eq('vehicle', filters.vehicle);
  const { data, error } = await q;
  if (error) throw error;
  return (data as RideRow[]).map(toRide);
}

export async function getRide(id: string): Promise<Ride | null> {
  const { data, error } = await supabase.from('rides').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toRide(data as RideRow) : null;
}

/** Members joined with their profile (for the roster). */
export async function getRideMembers(rideId: string): Promise<RideMember[]> {
  const { data, error } = await supabase
    .from('ride_members')
    .select('id, ride_id, user_id, role, status, profiles(username, full_name, avatar_url)')
    .eq('ride_id', rideId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as any[]).map((m) => ({
    id: m.id, rideId: m.ride_id, userId: m.user_id, role: m.role, status: m.status,
    profile: m.profiles
      ? { username: m.profiles.username, fullName: m.profiles.full_name, avatarUrl: m.profiles.avatar_url }
      : undefined,
  }));
}

export type CreateRideInput = {
  title: string; description?: string; vehicle: Vehicle; startAt: string;
  meetLabel: string; meetLat: number; meetLng: number;
  joinPolicy: Ride['joinPolicy']; visibility: Ride['visibility'];
  capacity: number | null; route: RouteSnapshot | null;
};

export async function createRide(hostId: string, input: CreateRideInput): Promise<string> {
  const { data, error } = await supabase
    .from('rides')
    .insert({
      host_id: hostId, title: input.title, description: input.description ?? null,
      vehicle: input.vehicle, start_at: input.startAt, meet_label: input.meetLabel,
      meet_lat: input.meetLat, meet_lng: input.meetLng, join_policy: input.joinPolicy,
      visibility: input.visibility, capacity: input.capacity, route: input.route as any,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function joinRide(rideId: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_ride', { p_ride_id: rideId });
  if (error) throw error;
  return data as string; // resulting member status
}

export async function leaveRide(rideId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_ride', { p_ride_id: rideId });
  if (error) throw error;
}

/** This user's membership status for a ride, or null. */
export async function myMembership(rideId: string, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('ride_members').select('status')
    .eq('ride_id', rideId).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? (data.status as string) : null;
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS. (If the generated `Database` type rejects `rpc('join_ride', …)`, ensure Task 2
regenerated types include the functions.)

```bash
git add src/lib/rides.ts
git commit -m "feat(rides): Supabase data layer (list/get/members/create/join/leave)"
```

---

## Task 8: Public profile data access

**Files:**
- Create: `src/lib/profiles.ts`

- [ ] **Step 1: Implement**

```ts
import { supabase } from '@/lib/supabase';

export type PublicProfile = {
  id: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  defaultVehicle: string;
};

export async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_url, default_vehicle')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id, username: data.username, fullName: data.full_name,
    avatarUrl: data.avatar_url, defaultVehicle: data.default_vehicle,
  };
}
```

> Note: confirm `profiles` RLS allows reading other users' rows (needed for rosters). If the
> existing policy is owner-only, add to the migration (Task 1) a `profiles_select_public`
> policy: `create policy profiles_select_public on public.profiles for select using (true);`
> Check `supabase/migrations/0001_init_profiles.sql` first; only add if not already public-readable.

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add src/lib/profiles.ts
git commit -m "feat(profiles): public profile read access"
```

---

## Task 9: `RideCard` component

**Files:**
- Create: `src/components/ride-card.tsx`
- Test: `src/components/__tests__/ride-card.test.tsx`

Follow `src/components/route-card.tsx` for style/theming conventions.

- [ ] **Step 1: Write the failing test**

```tsx
import { render } from '@testing-library/react-native';
import { RideCard } from '@/components/ride-card';
import type { Ride } from '@/lib/ride-types';

const ride: Ride = {
  id: 'r1', hostId: 'h', title: 'Saturday hills', description: null, vehicle: 'bike',
  startAt: '2999-01-03T08:00:00Z', meetLabel: 'Ferry Building', meetLat: 37.79, meetLng: -122.39,
  joinPolicy: 'open', visibility: 'public', capacity: 8, status: 'open', route: null,
  goingCount: 3, createdAt: '2026-06-01T00:00:00Z',
};

describe('RideCard', () => {
  it('shows the title, meeting point, and going/capacity', () => {
    const { getByText } = render(<RideCard ride={ride} onPress={() => {}} />);
    getByText('Saturday hills');
    getByText('Ferry Building');
    getByText('3/8 going');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest ride-card`
Expected: FAIL — cannot find module `@/components/ride-card`.

- [ ] **Step 3: Implement**

```tsx
// A ride summary card for the feed.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatStartAt, spotsLeft } from '@/lib/ride-state';
import type { Ride } from '@/lib/ride-types';

export function RideCard({ ride, onPress }: { ride: Ride; onPress: () => void }) {
  const colors = useTheme();
  const cap = ride.capacity;
  const going = `${ride.goingCount}${cap !== null ? `/${cap}` : ''} going`;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{formatStartAt(ride.startAt)}</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>{ride.meetLabel}</Text>
      <View style={styles.row}>
        <Text style={[styles.badge, { color: colors.accent }]}>{ride.vehicle}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>{going}</Text>
        {spotsLeft(ride) === 0 && (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>· full (waitlist)</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: 4 },
  title: { fontSize: 17, fontWeight: '700' },
  meta: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  badge: { fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest ride-card`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ride-card.tsx src/components/__tests__/ride-card.test.tsx
git commit -m "feat(rides): RideCard feed component"
```

---

## Task 10: `JoinButton` component (state-aware)

**Files:**
- Create: `src/components/join-button.tsx`
- Test: `src/components/__tests__/join-button.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, fireEvent } from '@testing-library/react-native';
import { JoinButton } from '@/components/join-button';

describe('JoinButton', () => {
  it('shows Join then triggers onJoin when no membership and open policy', () => {
    const onJoin = jest.fn();
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="open" isFull={false} onJoin={onJoin} onLeave={() => {}} />,
    );
    fireEvent.press(getByText('Join ride'));
    expect(onJoin).toHaveBeenCalled();
  });
  it('shows "Request to join" under approval policy', () => {
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="approval" isFull={false} onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Request to join');
  });
  it('shows "Join waitlist" when full and open', () => {
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="open" isFull onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Join waitlist');
  });
  it('shows Leave when going and triggers onLeave', () => {
    const onLeave = jest.fn();
    const { getByText } = render(
      <JoinButton membership="going" joinPolicy="open" isFull={false} onJoin={() => {}} onLeave={onLeave} />,
    );
    fireEvent.press(getByText('Leave ride'));
    expect(onLeave).toHaveBeenCalled();
  });
  it('shows pending/waitlisted status labels', () => {
    const { getByText, rerender } = render(
      <JoinButton membership="pending" joinPolicy="approval" isFull={false} onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Request pending');
    rerender(<JoinButton membership="waitlisted" joinPolicy="open" isFull onJoin={() => {}} onLeave={() => {}} />);
    getByText('On waitlist · Leave');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest join-button`
Expected: FAIL — cannot find module `@/components/join-button`.

- [ ] **Step 3: Implement**

```tsx
// State-aware primary action for a ride detail screen.
import { Button } from '@/components/ui/button';
import type { JoinPolicy, MemberStatus } from '@/lib/ride-types';

type Props = {
  membership: MemberStatus | null;
  joinPolicy: JoinPolicy;
  isFull: boolean;
  onJoin: () => void;
  onLeave: () => void;
  loading?: boolean;
};

export function JoinButton({ membership, joinPolicy, isFull, onJoin, onLeave, loading }: Props) {
  if (membership === 'going') {
    return <Button label="Leave ride" variant="secondary" onPress={onLeave} loading={loading} />;
  }
  if (membership === 'pending') {
    return <Button label="Request pending" variant="secondary" disabled onPress={() => {}} />;
  }
  if (membership === 'waitlisted') {
    return <Button label="On waitlist · Leave" variant="secondary" onPress={onLeave} loading={loading} />;
  }
  // no active membership (null / left / removed / declined)
  const label =
    joinPolicy === 'approval' ? 'Request to join' : isFull ? 'Join waitlist' : 'Join ride';
  return <Button label={label} onPress={onJoin} loading={loading} />;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest join-button`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/join-button.tsx src/components/__tests__/join-button.test.tsx
git commit -m "feat(rides): state-aware JoinButton"
```

---

## Task 11: `MemberAvatars` roster component

**Files:**
- Create: `src/components/member-avatars.tsx`

- [ ] **Step 1: Implement** (presentational; verified via the detail screen + typecheck)

```tsx
// Roster of going members; each avatar links to that rider's public profile.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RideMember } from '@/lib/ride-types';

function initials(m: RideMember): string {
  const n = m.profile?.fullName || m.profile?.username || '?';
  return n.trim().slice(0, 2).toUpperCase();
}

export function MemberAvatars({ members }: { members: RideMember[] }) {
  const colors = useTheme();
  const going = members.filter((m) => m.status === 'going');
  return (
    <View style={styles.wrap}>
      {going.map((m) => (
        <Pressable
          key={m.id}
          onPress={() => router.push(`/user/${m.userId}`)}
          accessibilityLabel={`View ${m.profile?.fullName ?? 'rider'} profile`}
          style={[styles.avatar, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
          <Text style={[styles.initials, { color: colors.text }]}>{initials(m)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  avatar: {
    width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center', justifyContent: 'center',
  },
  initials: { fontSize: 14, fontWeight: '700' },
});
```

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add src/components/member-avatars.tsx
git commit -m "feat(rides): MemberAvatars roster"
```

---

## Task 12: Rides tab + discovery feed

**Files:**
- Modify: `src/app/(tabs)/_layout.tsx` (add a Rides tab)
- Create: `src/app/(tabs)/rides.tsx`

- [ ] **Step 1: Add the tab.** In `(tabs)/_layout.tsx`, follow the existing `Tabs.Screen`
  pattern and add a screen named `rides` titled "Rides" with an Ionicons `people` (or
  `bicycle`) icon, placed before `profile`. Match the existing icon/title prop shape exactly.

- [ ] **Step 2: Implement the feed** using react-query + `listRides`:

```tsx
// Rides feed: discover upcoming public group rides.
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/ride-card';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listRides } from '@/lib/rides';

export default function Rides() {
  const colors = useTheme();
  const { data: rides, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['rides', 'feed'],
    queryFn: () => listRides(),
  });

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>Group rides</Text>
        <Button label="Post a ride" onPress={() => router.push('/ride/create')} />
      </View>
      {isLoading ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading rides…</Text>
      ) : !rides || rides.length === 0 ? (
        <Text style={[styles.muted, { color: colors.textSecondary }]}>
          No upcoming rides yet. Post the first one!
        </Text>
      ) : (
        <FlatList
          data={rides}
          keyExtractor={(r) => r.id}
          refreshing={isRefetching}
          onRefresh={refetch}
          contentContainerStyle={{ gap: Spacing.three }}
          renderItem={({ item }) => (
            <RideCard ride={item} onPress={() => router.push(`/ride/${item.id}`)} />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.two, marginBottom: Spacing.three },
  heading: { fontSize: 28, fontWeight: '700' },
  muted: { fontSize: 14 },
});
```

- [ ] **Step 3: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add "src/app/(tabs)/_layout.tsx" "src/app/(tabs)/rides.tsx"
git commit -m "feat(rides): Rides tab + discovery feed"
```

---

## Task 13: Create-ride screen

**Files:**
- Create: `src/app/ride/create.tsx`

Reuse `VehiclePicker`, `PlaceField` (meeting point), `Button`, `TextField`, `Screen`. Route
attach (1a): if the user arrives from a planned route, accept it via params; otherwise the
field is left empty (full route-picker UI is a 1b refinement). Build the `RouteSnapshot` from
the active/just-planned `PlannedRoute` when present.

- [ ] **Step 1: Implement** the form: title (`TextField`), description (`TextField`,
  multiline), `VehiclePicker`, a date/time entry (native `DateTimePicker` if available,
  else an ISO text field validated by `new Date(...)`), meeting point via `PlaceField`
  (store `meetLabel/meetLat/meetLng` from the selected `GeocodeResult`), capacity
  (`TextField`, numeric, empty = unlimited), `join_policy` and `visibility` as two-option
  toggles (reuse the `VehiclePicker` segmented style or simple `Pressable` pills). On submit,
  call `createRide(session.user.id, input)` and `router.replace('/ride/' + id)`. Guard:
  require auth (`useAuth`), title length ≥ 3, a selected meeting point, and a future
  `start_at`; show inline errors with the existing `notify` pattern from `(tabs)/index.tsx`.
  Build `route` from a `PlannedRoute` (passed via `setActiveRoute`/params) mapping to
  `RouteSnapshot`; pass `null` if none.

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add src/app/ride/create.tsx
git commit -m "feat(rides): create-ride screen"
```

---

## Task 14: Ride detail screen

**Files:**
- Create: `src/app/ride/[id].tsx`

- [ ] **Step 1: Implement.** Load with react-query: `getRide(id)`, `getRideMembers(id)`,
  and (if signed in) `myMembership(id, user.id)`. Render: title, `formatStartAt(start_at)`,
  meet label, host; if `ride.route` render `<RouteMap coordinates={route.coordinates}
  profile={route.profile} />` + `<RouteLegend />` (reuse the grade coloring). Show
  `goingCount` + capacity and `<MemberAvatars members={members} />`. Render `<JoinButton
  membership={...} joinPolicy={ride.joinPolicy} isFull={spotsLeft(ride) === 0}
  onJoin={...} onLeave={...} />` wired to `useMutation` calling `joinRide(id)` / `leaveRide(id)`,
  invalidating `['ride', id]`, `['ride', id, 'members']`, `['ride', id, 'me']`, and
  `['rides','feed']` on success. Use `deriveRideState` to show cancelled/completed banners and
  hide the join button when not `upcoming`/`full`. Require auth to join (else prompt sign-in).

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add "src/app/ride/[id].tsx"
git commit -m "feat(rides): ride detail with join/leave + roster"
```

---

## Task 15: Public profile screen

**Files:**
- Create: `src/app/user/[id].tsx`

- [ ] **Step 1: Implement.** react-query `getPublicProfile(id)`; render an avatar/initials
  circle, `fullName`, `@username`, and `defaultVehicle`. Reuse `Screen`, `useTheme`. Show a
  "Profile not found" state when null. Keep it read-only (no edit controls).

- [ ] **Step 2: Typecheck + commit**

Run: `npm run typecheck`
Expected: PASS.

```bash
git add "src/app/user/[id].tsx"
git commit -m "feat(profiles): public profile screen"
```

---

## Task 16: Verification gate

**Files:** none (verification only)

- [ ] **Step 1: Unit + type + build**

Run: `npm test && npm run typecheck && npm run export:web`
Expected: all green; `dist/` written.

- [ ] **Step 2: DB security smoke (against live Supabase).** With the Supabase MCP
  `execute_sql`, verify (a) `join_ride` waitlists past capacity and `leave_ride` promotes the
  oldest waitlister; (b) a second concurrent `join_ride` on the last seat yields exactly one
  `going` and one `waitlisted`; (c) `ride_members_select` hides `pending`/`waitlisted` rows
  from non-host, non-self users; (d) an `unlisted` ride is absent from `listRides`. Record the
  queries + results.

- [ ] **Step 3: Browser smoke.** Start the web preview, sign in, post a ride, see it in the
  feed, open detail, join (second account → waitlist when capacity is 1), confirm going-count
  and roster update, tap an avatar to the public profile. Screenshot evidence.

- [ ] **Step 4: Commit any fixes; stop for review.**

---

## Self-review notes

- **Spec coverage:** schema/RLS/RPC (T1–T2), types (T3), derivation+guards+optimistic outcome
  (T4–T6), data layer (T7–T8), feed/create/detail/public-profile (T9–T15), security+browser
  verification (T16). Messaging and host-controls are out of 1a by design (1b / Phase 2).
- **Type consistency:** `Ride`/`RideMember`/`RouteSnapshot`/`MemberStatus`/`JoinPolicy` defined
  in T3 and used unchanged in T4–T15; `joinOutcome`/`canJoin`/`deriveRideState`/`spotsLeft`/
  `formatStartAt` defined in T4–T6 and consumed in components/screens.
- **Open confirmations during execution:** (a) live-DB migration apply (T2 gate); (b) whether
  `profiles` is already public-readable (T8 note — add policy in T1 only if needed); (c) exact
  `Tabs.Screen` prop shape (T12 step 1).
- **Parallelization:** after T1–T3, dispatch T4–T6 / T7–T8 / T9–T11 as disjoint streams;
  screens T12–T15 each own one file and depend only on the data layer + components.
```
