# Live Peloton — Design

**Date:** 2026-06-29
**Branch target:** `feat/group-rides` (new work branch `feat/live-peloton`)
**Status:** Approved (brainstorming) → ready for plan

## Why

Strava is solo activity, social *after* the ride. Komoot is solo planning, dead social.
AllTrails is hiking discovery. Nobody owns **real-time group cycling** — the most social
thing in the sport, treated everywhere as a solo activity you compare later. Hillwise already
has the group-ride + chat + DM + follow plumbing. Live Peloton makes group rides *live*: the
signature differentiator, not catch-up.

## Scope (v1)

All four capabilities, sequenced inside the plan:

1. **Live rider map** — every active member's live position on one shared map (avatar + color,
   updating real time). Foundation.
2. **Gap distances** — how far ahead/behind each rider is from the front rider.
3. **Drop alerts + No-Drop + Regroup** — auto-detect a rider falling behind a threshold → ping
   front riders; No-Drop nudges leaders; auto-suggest a regroup spot when the group splits.
4. **Spectator track link** — shareable web link so non-app family/friends watch live in a
   browser (uses existing web SPA).

### GPS mode decision

**Foreground-first.** v1 streams location while the app is open / live map visible (phone
mounted on bars). Backgrounded/locked → your dot goes `stale`→`gone` (honest, expected).
Background GPS is a **separate prerequisite-free follow-up project** that later unlocks pocket
riding. Live Peloton does not block on it.

### Out of scope (follow-ups)

- Background-GPS streaming (own project).
- Position history / replay (only latest position persisted; privacy + cost).
- Voice/audio drop alerts (visual banners only in v1).
- Native interactive map verification (needs EAS dev build; web-verified like prior features).

## Architecture

Approach **C (Hybrid)**: Supabase Realtime **broadcast** for the live firehose **+** a bounded
**snapshot table** (one latest-position row per rider) for late-join, spectator, and recovery.
Chosen over pure-broadcast (blank on join) and pure DB-write (write-heavy, free-tier cost).
All gap/drop/regroup math is **pure client logic** — no server compute.

### 1. Data model (migration `0023`)

**`live_ride_members`** — bounded snapshot, **one row per (ride_id, user_id)**, upserted (NOT a
history log; latest position only):

| column | type | notes |
|---|---|---|
| `ride_id` | uuid fk rides | |
| `user_id` | uuid fk auth.users | |
| `lng`, `lat` | double precision | |
| `speed_mps` | real null | |
| `heading` | real null | degrees, null if unavailable |
| `is_live` | boolean | false on leave/finish |
| `updated_at` | timestamptz | drives staleness |

PK `(ride_id, user_id)`. RLS: active ride members **and** holders of a valid spectator token may
`select`; a user may `insert`/`update` only their own row.

**`live_ride_sessions`** — one row per ride that has gone live:

| column | type | notes |
|---|---|---|
| `ride_id` | uuid pk fk rides | |
| `started_by` | uuid | host/initiator |
| `started_at` | timestamptz | |
| `ended_at` | timestamptz null | set on End |
| `spectator_token` | uuid | gates public web view; regenerable (revoke) |
| `no_drop` | boolean | host-controlled, broadcast to all |
| `regroup_lng`, `regroup_lat` | double precision null | host-set regroup point |

RLS: ride members read/write per host controls; spectator token grants read of the matching
`live_ride_members` rows (via a security-definer RPC keyed on token, so the token itself isn't
guessable across rides).

Realtime firehose channel: **`peloton:<rideId>`** — broadcasts position ticks + drop/regroup
events. Snapshot table = late-join + spectator + reconnect backfill. No position history kept.

### 2. Pure core — `lib/peloton-core.ts` (jest-tested, zero deps)

- `projectOntoRoute(point, coords) → { alongM, offRouteM }` — nearest-segment projection +
  cumulative along-polyline distance.
- `computeGaps(riders, route) → RiderGap[]` — each rider's `alongM`; gap = front rider's
  `alongM` − yours. **Route null → great-circle (haversine) distance from the front rider.**
- `detectDrops(gaps, thresholdM, prevDropped) → DropEvent[]` — riders beyond threshold behind
  the front group; **hysteresis** (drop at 500m, clear at 350m) so alerts don't flap.
- `suggestRegroup(riders, route) → LngLat` — point where the trailing rider catches the main
  group; default = front rider's current position, or nearest route vertex when a route exists.
- `staleness(updatedAt, now) → 'live' | 'stale' | 'gone'` — >10s `stale`, >60s `gone`.

All thresholds are named constants with `// ponytail:` notes (tunable; real-world calibration
knob — GPS jitter, urban canyons).

### 3. Client modules

- **`lib/peloton-channel.ts`** — thin wrapper over Supabase Realtime: subscribe/broadcast on
  `peloton:<rideId>`, presence join/leave, snapshot upsert **throttled to one write / ~5s** while
  broadcasting every ~2s. Mockable (tests stub `@/lib/supabase`).
- **`hooks/use-peloton.ts`** — owns the live session: starts foreground location watch (reuse
  `use-ride-recorder`/`use-watch-location` pattern), broadcasts position, subscribes to peers,
  merges presence + snapshot, runs `peloton-core` → returns
  `{ riders, gaps, drops, regroup, noDrop, myStatus }`.
- **Screen `app/ride/[id]/live.tsx`** — full-bleed map: peer dots (avatar + color; stale dimmed),
  gap labels, drop banner ("Dropped Jay · 2.0km back"), host controls (Go Live / End / No-Drop
  toggle / Set Regroup), "Share track" → spectator link. Web = mapbox-gl overlay (same pattern as
  Explore/Planner); native = static map until EAS dev build (documented caveat).
- **Spectator `app/watch/[token].tsx` (web)** — read-only: reads snapshot via token RPC +
  subscribes to channel, renders dots, no controls, no own location.

### 4. Data flow

Host taps **Go Live** → create `live_ride_sessions` row + open channel. Each member's app: watch
location → broadcast every ~2s + throttled snapshot upsert → receive peers → run
`computeGaps`/`detectDrops` locally → render. Drop crossing threshold → front riders' apps show
the banner (computed locally; no server push). **End / leave / finish** → set `is_live=false`,
`ended_at`, unsubscribe.

### 5. Edge cases / errors

- Ride has no route → crow-distance gaps; regroup = front rider position (no on-route vertex).
- Location permission denied → join **view-only** (see others; own dot absent).
- App backgrounded → broadcast stops; peers mark you `stale`→`gone` (expected, foreground-first).
- Channel drop → auto-resubscribe; snapshot table backfills on reconnect.
- Spectator token revocable (regenerate column); link dies when `ended_at` set.
- Free-tier realtime limits → cap broadcast ~2s, one snapshot write / ~5s.

### 6. Testing

- `peloton-core.test.ts` — projection, gaps (with + without route), drop hysteresis, staleness,
  regroup. Pure fixtures, no mocks.
- `peloton-channel.test.ts` — mock `@/lib/supabase` realtime (subscribe/broadcast/upsert stubs).
- tsc clean + full suite green before any commit (never commit on red tsc — project rule).
- Native realtime + interactive map verify needs an **EAS dev build** (documented, web-hidden
  like Explore/Planner). Web verifies chrome + multi-rider via two browser sessions.

## Sequencing (for the plan)

1. Migration `0023` + RLS + spectator-token RPC.
2. `peloton-core.ts` + tests (pure, no infra).
3. `peloton-channel.ts` + `use-peloton.ts` + tests.
4. Live map screen (dots + presence).
5. Gap distances.
6. Drop alerts + No-Drop + Regroup.
7. Spectator web view.
