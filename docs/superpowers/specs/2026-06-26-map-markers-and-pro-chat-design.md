# Map Markers + Pro (WhatsApp/Instagram-style) Chat Design

Date: 2026-06-26
Status: Approved

## Context
Three asks on top of shipped Rides + Messaging:
1. **Map markers** — show start + end point pins on the route map.
2. **Pro chat** — make the ride chat look/work like WhatsApp/Instagram.
3. **Post-ride flow** — after posting, land on the ride (with its chat reachable).

### Decisions (brainstormed)
- Chat MVP: **avatars + sender name with grouping**, **timestamps + day dividers**,
  **send photos**. Deferred: read receipts, typing indicators, reactions, replies,
  ride-context header.
- Post nav: **ride detail** — this is already current behavior (`router.replace('/ride/{id}')`).
  No change. The "chart" the user saw is the ride-detail route map + elevation legend.
- Map: **both** start (green) and end (red) pins.

## Feature 1 — Map start/end markers
- `static-map.ts` `staticMapUrl` gains optional `markers?: { lngLat: LngLat; color: string }[]`.
  Each renders as a Mapbox Static Images `pin-s+{hex}({lng},{lat})` overlay, comma-joined and
  placed before any path/GeoJSON overlay in the URL.
- `RouteMap` passes two markers: start = `coordinates[0]` (green `16A34A`), end =
  `coordinates[at end]` (red `DC2626`). Skips markers when <1 coordinate.
- Pure + unit-testable (URL string). No new dependency.

## Feature 2 — Pro chat
### Schema / storage (migration 0009)
- Relax `messages.kind` check to allow `'image'` (currently `'text'|'system'`).
- Public Storage bucket `chat-images` (public read). Insert policy: authenticated users.
  *ponytail: message-row RLS already gates who can read the URL; per-thread-member upload
  restriction is the upgrade path if abuse appears.*

### Data layer — `src/lib/messages.ts` + `src/lib/chat-format.ts` + `message-types.ts`
- `ChatMessage` gains `senderAvatarUrl: string | null` and `imageUrl: string | null`
  (for `kind === 'image'`, the public URL; stored in the row `body`).
- `listMessages` select adds `avatar_url` to the `profiles(...)` join; `messageRowToChat`
  maps `senderAvatarUrl` and, when `kind === 'image'`, sets `imageUrl = body`.
- New `sendImageMessage(threadId, senderId, uri)`: upload to `chat-images/{threadId}/{ts}.jpg`
  (reuse the avatar fetch→blob pattern), `getPublicUrl`, then insert `{ kind:'image', body:url }`.

### Pure logic (TDD) — `src/lib/chat-view.ts`
- `decorateMessages(msgs: ChatMessage[]): ChatRow[]` where `ChatRow` is either
  `{ type:'divider'; id; label }` or `{ type:'message'; msg; showName; showAvatar; showTail }`.
  - Inserts a day-divider row when the calendar day changes between consecutive messages
    (and before the first message).
  - Grouping: `showName`/`showAvatar` true on the first message of a same-sender run;
    `showTail` (renders the timestamp) true on the last message of a run or before a divider.
  - System messages always stand alone (no avatar/name/tail).
- `formatDayDivider(iso, now): string` → "Today", "Yesterday", else "Jun 27" / "Jun 27, 2025".

### UI — `src/app/chat/[threadId].tsx` (rewrite render path)
- FlatList renders `ChatRow[]` from `decorateMessages`.
- Incoming bubbles: left-aligned; when `showAvatar`, render `Avatar` (size 28) in a left gutter,
  else a same-width spacer so bubbles align; when `showName`, sender name above bubble.
- Outgoing bubbles: right-aligned, accent background, no avatar.
- `showTail`: small time (`h:mm a`) under the bubble.
- Image messages: render the photo (expo-image) in a rounded bubble (max 220×220, tap = no-op
  for MVP) instead of text.
- Day divider: centered pill with the label.
- Composer: add a 📎 attach button left of the field → expo-image-picker → `sendImageMessage`;
  keep text Send. Auto-scroll-to-end preserved.

## Feature 3 — Post nav
- No change (already lands on ride detail). Documented to avoid re-confusion.

## Testing
- Pure (TDD): `staticMapUrl` markers segment; `decorateMessages` (dividers + grouping flags);
  `formatDayDivider` (today/yesterday/older).
- Components (RTL): a chat row with image renders an image; incoming first-of-run shows name.
- DB (live): `kind='image'` insert allowed; `chat-images` bucket exists.
- Browser: send a text + an image in a ride's group chat; see avatars, grouped bubbles,
  timestamps, day divider; route map shows start + end pins.

## Rollout
- Migration `0009_chat_images_kind.sql` applied to live Supabase; types regenerated.
- expo-image-picker already installed.

## Risks
- **Static URL length** — pins + path could bloat the URL; pins are tiny, path already capped
  via `capCoordinates`/`capSegments`. Fine.
- **Image upload cross-platform** — same blob path as avatars; verify on web.
- **Grouping correctness** — covered by `decorateMessages` unit tests.

## Parallelization
Two file-disjoint streams:
- **Stream A (map):** `static-map.ts` + test, `route-map.tsx`.
- **Stream B (chat):** migration 0009, `message-types.ts`, `chat-format.ts`, `messages.ts`,
  `chat-view.ts` + test, `chat/[threadId].tsx`.
Within B: schema → types → data/pure logic (parallel) → UI.
