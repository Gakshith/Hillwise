# Group Rides — Phase 1 (Rides & Membership) Design

Date: 2026-06-24
Status: Approved

## Context

Hillwise plans hill-aware routes for individuals. This feature adds the social layer:
a rider can **post a group ride** ("riding A→B Saturday, join me"), others **discover** it,
**join** (instantly or by request), see **how many** are going and **who** (with profiles).
This is the foundation a startup community is built on.

Modeled on how real group-ride / event apps work (Strava Group Events, Komoot, Meetup):
a ride is an **event with an optional route, a host, and a roster of members in states**.

### Decisions locked in brainstorming

- **Join model:** host chooses per ride — `open` (instant) or `approval` (host approves).
- **Visibility:** `public` (discoverable) or `unlisted` (join via link/invite).
- **Route:** optional — a ride needs a meeting point + time; a Hillwise route may be attached.
- **Capacity:** optional max; extra joiners are **waitlisted** and auto-promoted when a spot frees.

## Goals

- Post, discover, and join group rides with correct, race-free membership.
- See live going-count and a roster of members linking to their public profiles.
- Server-enforced security (RLS) and atomicity (no double-booking the last spot).
- Pure, unit-tested logic; no regressions; migration reviewed before touching the live DB.

## Non-goals (later phases)

- **Messaging / group chat** (Phase 2 — realtime, members-only, own spec).
- **Push notifications, report/block UI, search** (Phase 3).
- **Realtime roster/count updates** — Phase 1 refreshes via react-query refetch on focus;
  realtime channels come with chat in Phase 2.

## Slices (one schema, shipped in two passes)

- **1a (MVP loop):** schema + RLS + `join_ride`/`leave_ride` RPCs + host-membership trigger;
  Rides tab + feed; create-ride; ride detail with open-join, going-count, roster; public
  profile view; capacity + waitlist.
- **1b (host controls & integrity):** approval flow (pending), approve/decline/remove,
  cancel / edit / transfer-host, lifecycle display (completed/cancelled), "My rides" filter.

The schema is designed once (covers all states) so 1b adds no migration churn beyond new RPCs.

## Data model

### Existing (reused)
`profiles(id, username, full_name, avatar_url, default_vehicle, …)`,
`saved_routes(…)`. Auth via Supabase session (`auth.uid()`). Vehicles: `bike|ebike|scooter|walk`.

### `rides`
| column | type | notes |
|---|---|---|
| `id` | uuid pk default gen_random_uuid() | |
| `host_id` | uuid not null → profiles(id) on delete cascade | |
| `title` | text not null | check length 3..120 |
| `description` | text | check length ≤ 2000, nullable |
| `vehicle` | text not null | check in (bike,ebike,scooter,walk) |
| `start_at` | timestamptz not null | stored UTC; client renders local |
| `meet_label` | text not null | meeting point name (never a home address) |
| `meet_lat` / `meet_lng` | double precision not null | meeting point coords |
| `join_policy` | text not null default 'open' | check in (open, approval) |
| `visibility` | text not null default 'public' | check in (public, unlisted) |
| `capacity` | int | null = unlimited; check (null or > 0) |
| `status` | text not null default 'open' | check in (open, cancelled, completed) |
| `route` | jsonb | **immutable snapshot** (see below), nullable |
| `going_count` | int not null default 0 | denormalized, trigger-maintained |
| `created_at` / `updated_at` | timestamptz not null default now() | |

Indexes: `(status, start_at)`, `(host_id)`, `(visibility, start_at)`.

**Derived (not stored):** `full` = `capacity is not null and going_count >= capacity`;
`completed` = `start_at < now()`. So no cron is needed for MVP; the feed filters
`status='open' and start_at >= now()`, and detail shows completed/cancelled from these.

**Route snapshot** (`rides.route` jsonb) — copied at attach time, NOT an FK to `saved_routes`
(which is owner-only under RLS, so an FK would hide the route from joiners). Shape:
`{ vehicle, origin: {label,lng,lat}, dest: {label,lng,lat}, distanceM, ascentM, descentM,
effortBucket, effortScore, coordinates: LngLat[], profile: ElevationSample[] }` — enough to
render the grade-colored `RouteMap` + elevation graph for every viewer, immune to later edits.

### `ride_members`
| column | type | notes |
|---|---|---|
| `id` | uuid pk default gen_random_uuid() | |
| `ride_id` | uuid not null → rides(id) on delete cascade | |
| `user_id` | uuid not null → profiles(id) on delete cascade | |
| `role` | text not null default 'member' | check in (host, member) |
| `status` | text not null | check in (going, pending, waitlisted, left, removed, declined) |
| `created_at` / `updated_at` | timestamptz not null default now() | waitlist order = created_at |
| | | **unique (ride_id, user_id)** — one row per user/ride; transitions in place |

Indexes: `(ride_id, status)`, `(user_id, status)`.

### Triggers
- **`rides AFTER INSERT`** → insert host membership `(role='host', status='going')`.
- **`ride_members AFTER INSERT/UPDATE/DELETE`** → recompute `rides.going_count` =
  count of members with `status='going'` for that ride.
- **`BEFORE UPDATE`** on both → `updated_at = now()`.

## Security & correctness

### RLS (enabled on both tables)
- **rides SELECT:** `visibility = 'public'` OR caller has a `ride_members` row for this ride
  with status in (going, pending, waitlisted). (Host has a host/going row, so host is covered.)
- **rides INSERT:** `with check host_id = auth.uid()`.
- **rides UPDATE/DELETE:** `using host_id = auth.uid()` (host edits/cancels; cancel is
  preferred over delete to preserve history).
- **ride_members SELECT:** caller can see the ride AND (`status='going'` OR `user_id=auth.uid()`
  OR caller is the ride's host). So the going-roster is visible to anyone who can see the ride;
  `pending`/`waitlisted` rows are visible only to that user and the host.
- **ride_members INSERT/UPDATE/DELETE:** no direct policy (denied). All membership changes go
  through `security definer` RPCs that enforce the rules.

### RPCs (security definer, `set search_path = ''`, following migration 0003's hardening)
- **`join_ride(p_ride_id uuid) returns text`** — `SELECT … FOR UPDATE` on the ride; reject if
  missing / `status<>'open'` / `start_at <= now()` / caller is host. Idempotent if already
  going/pending/waitlisted. Outcome: `approval` → `pending`; `open` & (`capacity is null` or
  `going_count < capacity`) → `going`; else → `waitlisted`. Upsert membership on conflict
  `(ride_id,user_id)`. Returns the new status.
- **`leave_ride(p_ride_id uuid)`** — caller must be a member and **not the host** (host must
  cancel or transfer). Sets `status='left'`; if they were `going` and capacity is set, promote
  the oldest `waitlisted` member to `going`.
- **(1b) `approve_member` / `decline_member` / `remove_member`** (host only),
  **`cancel_ride`** (host only → `status='cancelled'`), **`transfer_host`** (host only),
  **`update_ride`** (host only, flags material time/route changes).

## Screens & navigation

New routes under `src/app/`:
- **`(tabs)/rides.tsx`** — Rides feed (new tab; edit `(tabs)/_layout.tsx`). Segments
  **Discover** / **My rides** (My rides = 1b). Cards: host avatar, title, start time (local),
  meet point, vehicle, `going/capacity`, route distance + effort if attached. Filters:
  vehicle, date, proximity (reuse rider geo from `getCurrentLocation`); paginated.
- **`ride/create.tsx`** — title, description, vehicle (`VehiclePicker`), date/time, meeting
  point (`PlaceField`), optional attach route (from a just-planned or saved route), capacity,
  join policy, visibility.
- **`ride/[id].tsx`** — header + grade-colored `RouteMap` (if route) + elevation graph; a
  **state-aware action button** (Join / Request to join / Leave / Pending / Waitlisted #N /
  Full); going-count + capacity; **roster of avatars → tap opens `user/[id]`**; host controls
  (1b); cancelled/completed banners.
- **`user/[id].tsx`** — read-only public profile (avatar, full name, username, default
  vehicle). The existing `(tabs)/profile.tsx` stays the owner's editable view.

### Data layer (follows existing thin-handler + pure-logic pattern)
- **`src/lib/ride-types.ts`** — `Ride`, `RideMember`, `RouteSnapshot`, `JoinPolicy`,
  `Visibility`, `RideStatus`, `MemberStatus`, `RideListItem`.
- **`src/lib/rides.ts`** — Supabase data access + react-query helpers: `listRides(filters)`,
  `getRide(id)`, `getRideMembers(id)`, `createRide(input)`, `joinRide(id)` (rpc),
  `leaveRide(id)` (rpc); 1b adds the host-control rpc wrappers.
- **`src/lib/ride-state.ts`** (pure, TDD) — `deriveRideState(ride, now)` →
  `upcoming|full|cancelled|completed`; `joinOutcome(capacity, goingCount, policy)` →
  `going|waitlisted|pending` (mirrors the RPC for optimistic UI); `canJoin(ride, membership,
  now)`; `spotsLeft(ride)`; `formatStartAt(date)`.
- **`src/lib/profiles.ts`** — `getPublicProfile(id)`.
- Components: `ride-card.tsx`, `member-avatars.tsx`, `join-button.tsx` (state-aware).

## Edge cases (explicitly handled)
- Join your own / past / cancelled / completed ride → rejected in `join_ride`.
- Duplicate join → unique constraint + idempotent RPC (returns current status).
- Last-spot race (two simultaneous joins) → `FOR UPDATE` row lock makes it serial; the second
  becomes `waitlisted`.
- Leave then rejoin → same membership row transitions `left → going/pending/waitlisted`.
- Host cannot "leave" → must cancel (1b) or transfer host (1b).
- Host account deleted → `on delete cascade` removes their rides + memberships (MVP);
  transfer-on-delete is a Phase 3 refinement.
- Capacity lowered below current going-count (host edit, 1b) → no auto-removal; new joiners
  waitlist until count drops. Documented behavior.
- Unlisted ride → excluded from the feed; reachable by id (deep link) and joinable.

## Testing
- **Pure logic (TDD):** `ride-state.ts` — state derivation, `joinOutcome`, `canJoin`,
  `spotsLeft`, `formatStartAt` across upcoming/full/cancelled/completed/approval cases.
- **Components (RTL):** `ride-card` rendering; `join-button` across every membership state.
- **DB (integration):** migration applies cleanly; RLS verified (a non-member cannot read an
  unlisted ride or pending rows; a member can read the going-roster); `join_ride` waitlists
  past capacity and `leave_ride` promotes — verified against the live Supabase project with a
  documented SQL check script. Not run in jest.
- **Gate:** `npm test`, `npm run typecheck`, `npm run export:web` all green before "done".

## Rollout
- **`supabase/migrations/0005_rides.sql`** — tables, indexes, RLS, triggers, RPCs.
  Touches the **live cloud Supabase**; **shown to the user and confirmed before applying.**
- Regenerate `src/lib/database.types.ts` after the migration.
- Basic abuse guard: cap open rides per host (e.g. 20) inside `create`/policy — Phase 1b.

## Risks
- **RLS mistakes leak data** → mitigate with explicit policy tests (member vs non-member).
- **Live-DB migration** → review + confirm; migration is additive (new tables only).
- **No realtime in Phase 1** → counts/roster can be briefly stale; acceptable, refetch on
  focus; realtime arrives with chat (Phase 2).
- **Timezones** → always store `timestamptz` UTC, format client-side.
