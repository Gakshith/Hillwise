# Invite-to-Ride Links — Design

**Date:** 2026-07-04
**Branch target:** `feat/group-rides` (work branch `feat/invite-links`)
**Status:** Approved (brainstorming) → ready for plan

## Why

Group rides are Hillwise's network-effect engine: every invite is a multi-person acquisition
event. Today the ride Share button copies `/ride/<id>` — a link that bounces logged-out or
non-member invitees to a dead end. This feature gives every ride a public teaser landing page
so an invite link actually lands. Growth feature 2 of 3 (share graphic ✅ → **invite links** →
weekly friends leaderboard).

## Scope (v1 — user-selected: teaser page only)

- **Public teaser page** `/join/<rideId>`, reachable WITHOUT login (outside the auth gate):
  ride title, date/time, host (name + avatar), vehicle, route stats (distance/ascent) when a
  route exists, going count + spots left.
- CTA: no session → **"Sign in to join"** (routes to sign-in); active session → **"Open ride"**
  (routes to `/ride/<id>`).
- **Share = invite:** `shareRide()` switches its URL from `/ride/<id>` to `/join/<id>` — every
  existing ride Share button becomes an invite link.
- Unlisted rides are readable on the teaser via a token-strength argument: possessing the link
  = possessing the ride UUID (128-bit random). The RPC exposes teaser fields only — no roster,
  no chat, no meet coordinates beyond the label.

### Out of scope (follow-ups, in order of value)

- **Return-to-ride after sign-in** (invitee lands on the ride with Join prominent) — the
  natural next step; v1 lands invitees on the home tabs after auth.
- Auto-join on sign-in; invite attribution (`invited_by` / `?ref=`); revocable invite tokens.
- Web deploy (links reach full acquisition power once the SPA is hosted; code is identical).

## Architecture

### 1. Migration `0024_ride_invite.sql`

RPC `ride_invite_view(p_ride uuid)` — `security definer`, `set search_path to ''`, granted to
`anon, authenticated`. Returns one row (or zero when the ride doesn't exist):

`title text, start_at timestamptz, end_at timestamptz, meet_label text, vehicle text,
status text, going_count bigint (count of ride_members where status='going'),
capacity int, host_name text (profiles.full_name → username → 'A rider'),
host_avatar text, distance_m double precision null, ascent_m double precision null`
(route stats pulled from the ride's `route` jsonb when present).

Cancelled/completed rides still return (screen shows state via existing `deriveRideState`).

### 2. `src/lib/invites.ts`

`type InviteRide = { title: string; startAt: string; endAt: string | null; meetLabel: string;
vehicle: string; status: string; goingCount: number; capacity: number | null;
hostName: string; hostAvatar: string | null; distanceM: number | null; ascentM: number | null }`

`getInviteRide(rideId: string): Promise<InviteRide | null>` — calls the RPC, maps snake→camel,
`null` on empty. Jest test mocks `@/lib/supabase`.

### 3. Screen `src/app/join/[rideId].tsx`

Registered in `_layout.tsx` OUTSIDE `Stack.Protected` (alongside privacy/terms) so it renders
logged-out. Layout: brand header, ride card (title, `formatStartAt` date, host avatar+name,
stats row, spots left via existing `spotsLeft`-style derivation from goingCount/capacity),
CTA button per session state, and a "ride unavailable" state when `getInviteRide` returns
null or errors.

### 4. Share entry point

`shareRide()` in `src/components/ride-actions.tsx`: `Linking.createURL('/join/' + rideId)`
instead of `/ride/...`. No other share surfaces change.

## Edge cases

- Unknown/deleted ride id → unavailable state (RPC returns zero rows).
- Cancelled/full rides → teaser still renders; CTA label unchanged (join semantics resolved
  on the ride screen after auth).
- Host profile missing name → username → "A rider" chain inside the RPC.
- No route on ride → stats row shows date/meet only (distance/ascent omitted).

## Testing

- `src/lib/__tests__/invites.test.ts` — RPC call + row mapping + null-on-empty (mocked client).
- Browser verify (I can do this fully — no auth gate): open `/join/<seeded-public-ride>` and
  `/join/<unlisted-ride>` logged out → teaser renders; `/join/<garbage-uuid>` → unavailable;
  logged in → "Open ride" routes to detail. Screenshots to `Artifacts/`.
- tsc + full suite green before any commit.

## Sequencing (for the plan)

1. Migration `0024` + apply + types regen.
2. `invites.ts` + test.
3. `/join/[rideId]` screen + layout registration.
4. `shareRide` URL switch + browser verify.
