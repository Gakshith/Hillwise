# Ride Messaging (Phase 2) Design

Date: 2026-06-24
Status: Approved

## Context

Group Rides (Phase 1) lets riders post, discover, and join rides. Phase 2 adds
**communication**: a per-ride **group chat** for confirmed riders, **DM the host**
for non-members, and **system messages** for key events — all **realtime**.

### Decisions (brainstormed)
- **Scope:** per-ride group chat **and** DM-the-host.
- **Participants:** group chat = `going` members + host; DM = host + that guest.
- **System messages:** yes — "X joined", "X left", "ride cancelled" in the group thread.

## Goals
- Members coordinate in a live, members-only group chat per ride.
- A non-member can DM the host about a ride; both sides see the thread live.
- Auto system messages mark joins/leaves/cancellation.
- Server-enforced access (RLS); no message forging; realtime delivery.

## Non-goals (later)
- A global "Messages" inbox listing all DM threads (DMs reachable from ride/profile for now).
- Read receipts / unread badges, typing indicators, attachments, reactions, edit/delete.

## Data model

### `message_threads`
`id`, `ride_id → rides (cascade)`, `kind ('group'|'dm')`, `guest_id → profiles (cascade, null for group)`, `created_at`.
- Partial unique index: one `group` thread per ride; one `dm` thread per `(ride_id, guest_id)`.
- A **group thread is auto-created per ride** (trigger on `rides` insert; existing rides backfilled).
- A **DM thread is created lazily** by `get_or_create_dm_thread`.

### `messages`
`id`, `thread_id → message_threads (cascade)`, `sender_id → profiles (set null; null = system)`,
`kind ('text'|'system')`, `body` (1–2000 chars), `created_at`. Index `(thread_id, created_at)`.
Added to the `supabase_realtime` publication for live inserts.

## Security (RLS)

Helper `can_access_thread(thread_id, uid)` (`security definer`, recursion-safe):
- **group:** uid is the ride's host OR a `going` member of the ride.
- **dm:** uid is the ride's host OR the thread's `guest_id`.

Policies:
- `message_threads SELECT`: `can_access_thread(id, auth.uid())`. No direct insert (group via
  trigger, dm via RPC — both `security definer`).
- `messages SELECT`: `can_access_thread(thread_id, auth.uid())`.
- `messages INSERT`: `sender_id = auth.uid()` AND `kind = 'text'` AND `can_access_thread(...)`.
  (Users cannot forge `system` messages; those are inserted by `security definer` code with
  `sender_id = null`.)

## RPCs & triggers
- `get_or_create_dm_thread(ride_id) → uuid` (`security definer`): for the caller (guest),
  returns or creates the DM thread `(ride, host, guest = auth.uid())`. Rejects host-self DM.
- `post_system_message(ride_id, body)` (`security definer`, trigger-only): inserts a `system`
  message into the ride's group thread.
- Trigger on `ride_members` insert/update: on transition into `going` (non-host) → "X joined";
  into `left` → "X left".
- `cancel_ride` (redefined): also posts "The host cancelled this ride" to the group thread.
- Trigger on `rides` insert: create the group thread.

## Screens & data layer
- **`chat/[threadId].tsx`** — reusable for group + DM: a live message list (own vs others vs
  centered system lines) + a composer (`TextField` + Send). Subscribes to realtime inserts.
- **Ride detail** gains: a **"Chat"** button (host or `going` member → group thread) and a
  **"Message host"** button (non-host viewer → `get_or_create_dm_thread`).
- **`src/lib/messages.ts`**: `getGroupThread(rideId)`, `getOrCreateDmThread(rideId)` (rpc),
  `listMessages(threadId)`, `sendMessage(threadId, body)` (insert), `subscribeToThread(threadId,
  onInsert)` (Supabase Realtime channel; returns an unsubscribe).
- **`src/lib/message-types.ts`**: `MessageThread`, `ChatMessage` (with `sender` profile, `mine`).
- Pure helper (TDD): `src/lib/chat-format.ts` — `messageRowToChat(row, myId)` mapping + a
  `groupConsecutive`/day-divider helper if needed.

## Testing
- Pure: `chat-format` mapping (own/other/system, sender name) unit-tested.
- DB (live): RLS — a non-`going` user cannot read a group thread; a third party cannot read a
  DM; insert rejects forged `system`/`sender_id`. `get_or_create_dm_thread` idempotent.
- Browser: open group chat, send a message, see it live; "Message host" opens a DM; a join
  produces a system line.

## Rollout
- Migration `0007_messaging.sql` (tables, partial unique indexes, RLS, helper, dm RPC,
  group-thread + system-message triggers, `cancel_ride` redefine, realtime publication,
  backfill group threads for existing rides). Applied to live Supabase; types regenerated.

## Risks
- **RLS recursion** → use `security definer` `can_access_thread` (same pattern as `can_see_ride`).
- **Realtime auth** → RLS applies to realtime; only accessible threads stream. Verify the
  channel filter + cleanup to avoid leaks.
- **Missing group thread on old rides** → migration backfills; `getGroupThread` tolerates null.
