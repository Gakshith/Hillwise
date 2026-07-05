# Weekly Friends Leaderboard — Design

**Date:** 2026-07-04
**Branch target:** `feat/group-rides` (work branch `feat/leaderboard`)
**Status:** Approved (brainstorming) → ready for plan

## Why

Comparison against people you know is the stickiest retention emotion in fitness apps
(Strava's core loop). Hillwise already has follows + completed rides + rider stats — a weekly
"you vs the riders you follow" leaderboard turns that latent data into a reason to open the app
on non-ride days. Growth feature 3 of 3 (share graphic ✅ → invite links ✅ → **leaderboard**).

## Scope (v1 — user-selected: in-app leaderboard, no push)

- **Leaderboard screen**: me + everyone I follow, ranked by **this week's total distance** from
  `completed_rides`, with climb + rides-count columns; my own row highlighted; week navigation
  (‹ prev / this week ›); empty state when nobody rode.
- Entry point: a **"Leaderboard" item in the account dropdown menu** (next to "Your Stats").
- Week boundary: **Monday 00:00 local** through the following Monday.

### Out of scope (follow-ups)

- Weekly **push digest** (pg_cron weekly job → send-push "You're #3, 12km behind Jay") — needs
  eas projectId + device to verify; deferred.
- Club/group scoping, all-time boards, other metrics (time, elevation-ranked), following-back gating.

## Architecture

### 1. Migration `0025_friends_leaderboard.sql`

RPC `friends_leaderboard(p_start timestamptz, p_end timestamptz)` — **security invoker** (normal
RLS applies; `completed_rides` is public-read, so this is safe and needs no definer). Aggregates
rides in `[p_start, p_end)` for the caller **plus everyone the caller follows**:

```
returns table (user_id uuid, name text, avatar_url text,
               distance_m double precision, ascent_m double precision, rides int)
```
Set = `{ auth.uid() } ∪ { following_id where follower_id = auth.uid() }`. Group by rider, sum
distance/ascent, count rides. Only riders with ≥1 ride in the window appear. Name =
`coalesce(full_name, username, 'A rider')`. Ranking is done client-side (keeps the RPC simple
and lets ties/formatting live in tested pure code).

### 2. `src/lib/leaderboard-core.ts` (pure, jest-tested)

- `startOfWeek(now: Date): Date` — Monday 00:00 **local**.
- `addWeeks(d: Date, n: number): Date`.
- `weekLabel(weekStart: Date, now: Date): string` — "This week" if it contains `now`, else
  `"Jun 23 – 29"` (start–end, en-US short).
- `rankRiders(rows: LeaderRow[]): RankedRider[]` — sort by `distanceM` desc; **dense rank**
  (equal distance → equal rank); stable tiebreak by `name`. `RankedRider = LeaderRow & { rank: number }`.
- `gapToLeaderM(ranked: RankedRider[], userId: string): number | null` — leader distance minus
  the given rider's; `0` for the leader; `null` if the rider isn't present.
- `LeaderRow = { userId: string; name: string; avatarUrl: string | null; distanceM: number; ascentM: number; rides: number }`.

### 3. `src/lib/leaderboard.ts`

`getFriendsLeaderboard(weekStart: Date): Promise<LeaderRow[]>` — computes `[weekStart, +7d)`,
calls the RPC with ISO bounds, maps snake→camel. Jest test mocks `@/lib/supabase`.

### 4. Screen `src/app/leaderboard.tsx` (auth-gated)

Header "This week" / dated label with ‹ › week nav; ranked list rows (rank badge, avatar, name,
`distance mi` primary + `climb ft · N rides` secondary), **my row highlighted** (accent border),
empty state ("No rides logged this week — get out there 🚴"). Data via `useQuery(['leaderboard',
weekStartISO])` → `getFriendsLeaderboard` → `rankRiders`. Registered inside `Stack.Protected`.

### 5. Account menu entry

Add a "Leaderboard" row to the existing account dropdown menu component (the one already listing
Profile / Saved routes / Activities / Your Stats / …), routing to `/leaderboard`. Match the
existing item pattern exactly.

## Edge cases

- Nobody (incl. me) rode this week → empty state.
- I follow nobody → board shows just me (if I rode) or empty state.
- Ties on distance → same rank, ordered by name.
- Future week nav → allowed but will just be empty; "This week" is the default landing.
- Rider with rides but null profile name → "A rider".

## Testing

- `leaderboard-core.test.ts` — startOfWeek (incl. Sunday/Monday edge), weekLabel, rankRiders
  (dense rank + ties), gapToLeaderM. Pure fixtures.
- `leaderboard.test.ts` — RPC bounds + row mapping (mocked client).
- Browser verify: open `/leaderboard` logged in (auth-gated — needs a login; if I can't, hand the
  click-test to the user); RPC smoke-tested live via Management API against a real follower graph.
- tsc + full suite green before every commit.

## Sequencing (for the plan)

1. Migration `0025` + apply + smoke-test + types regen.
2. `leaderboard-core.ts` + tests.
3. `leaderboard.ts` client + test.
4. `/leaderboard` screen + account-menu entry + registration.
