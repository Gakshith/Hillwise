# Messages Inbox + Rider-to-Rider DMs Design

Date: 2026-06-27
Status: Approved

## Context / root cause
DMs persist and RLS lets the recipient read them, but **there is no screen that lists a
user's threads**, and DMs are **host-only** (`get_or_create_dm_thread` refuses non-host
callers and stores only `guest_id`, host implied). So a guest can message the host, but the
host has no inbox to discover/open/reply — DMs are effectively write-only. Confirmed via DB:
DM thread `c753dd2c` has 3 guest messages the host can't reach in the UI. Realtime (messages
in `supabase_realtime`) and RLS are fine — the gap is UI + DM model.

## Decisions (brainstormed)
- DM scope: **any two riders who share a ride** (host or member ↔ host or member), ride-scoped.
- Inbox: **new Messages tab** (Plan / Rides / Messages / Profile).

## Schema — migration 0010
- `message_threads.recipient_id uuid references auth.users(id)` (nullable; null for group).
- Backfill existing DMs: `recipient_id = rides.host_id` for the thread's ride.
- Replace the DM uniqueness index with an unordered-pair one:
  `unique (ride_id, least(guest_id,recipient_id), greatest(guest_id,recipient_id)) where kind='dm'`.
- `can_access_thread` DM branch → `p_uid in (t.guest_id, t.recipient_id)`.
- New RPC `get_or_create_dm(p_ride_id uuid, p_other uuid) returns uuid` (security definer):
  - `v_uid = auth.uid()`; reject self, reject unauthenticated.
  - Both `v_uid` and `p_other` must be **ride participants** = host OR a `ride_members` row
    with status in ('going','waitlisted'). Else raise.
  - Find existing DM with `{guest_id,recipient_id} == {v_uid,p_other}` (either order); else
    insert `(ride_id, 'dm', guest_id=v_uid, recipient_id=p_other)`. Return id.
- New RPC `list_my_threads()` returns one row per accessible thread:
  `thread_id, ride_id, kind, ride_title, other_id, other_name, other_avatar, last_body,
   last_kind, last_at`. DM `other_*` = the counterpart profile; group `other_*` null (uses
  ride_title). Ordered by `last_at desc nulls last`. Security definer, gated by
  `can_access_thread`.
- Drop the old `get_or_create_dm_thread` (single caller migrated to `get_or_create_dm`).

## Data layer — `src/lib/messages.ts`
- `getOrCreateDm(rideId, otherUserId): Promise<string>` → rpc `get_or_create_dm`.
- `getThreadMeta(threadId): Promise<{ rideId: string; kind: 'group'|'dm'; title: string }>`
  (so the chat screen knows its ride for profile links + header).
- `listMyThreads(userId): Promise<ThreadSummary[]>` → rpc `list_my_threads`, mapped to a
  view-model. (`userId` kept for query-key parity; RPC uses auth.uid().)
- Remove `getOrCreateDmThread`.

## Pure view-model — `src/lib/thread-summary.ts`
- `ThreadSummary = { threadId; rideId; kind; title; otherId: string|null; lastPreview: string;
  lastAt: string|null }`.
- `toThreadSummary(row)`: title = dm ? other_name||'Rider' : ride_title; `lastPreview` =
  last_kind==='image' ? '📷 Photo' : (last_body || 'No messages yet'). Unit-tested.

## Screens
- **`src/app/(tabs)/messages.tsx`** (new) + add `messages` to `(tabs)/_layout.tsx` with a
  `chatbubble` icon, between Rides and Profile. Lists `listMyThreads` via react-query:
  each row = Avatar (dm: counterpart; group: ride/group glyph) + title + last preview +
  relative time; tap → `/chat/{threadId}`. Empty state.
- **`src/app/chat/[threadId].tsx`**: fetch `getThreadMeta`; show a header (title). Make each
  incoming avatar/name a `Pressable` → `/user/{senderId}?rideId={rideId}`.
- **`src/app/user/[id].tsx`**: read optional `rideId` param; when present and viewing someone
  else, show a **Message** button → `getOrCreateDm(rideId, id)` → `/chat/{threadId}`.
- **`src/app/ride/[id].tsx`**: replace `getOrCreateDmThread(id)` call with
  `getOrCreateDm(id, hostId)` for the existing "Message host" button.

## Testing
- Pure (TDD): `toThreadSummary` (dm vs group title, image/empty preview).
- DB (live, via Management API): `get_or_create_dm` returns same id for A→B and B→A; rejects a
  non-participant; `list_my_threads` returns a known thread for its participant.
- Browser: as guest, open a group chat → tap another rider → profile → Message → send;
  switch account → Messages tab shows the DM with preview → open → see the message + reply.

## Rollout
- Migration `0010_rider_dms.sql` applied live; types regenerated.

## Risks
- **Pair uniqueness** with `least/greatest` on uuid — valid (uuid is ordered). Verify the
  partial unique index builds.
- **Participant check** must include the host (host has no `ride_members` row in some flows —
  the trigger seeds host membership, but guard with an explicit `host_id` check anyway).
- Existing `getOrCreateDmThread` callers: only `ride/[id].tsx` + `messages.ts` — both migrated.

## Parallelization
- **Stream A (backend):** migration 0010 + RPCs (must land first), then data layer + pure
  view-model + its test.
- **Stream B (UI):** Messages tab + screen, chat header + avatar links, profile Message button,
  ride-detail call swap — depends on A's data-layer signatures (interfaces fixed in the plan).
