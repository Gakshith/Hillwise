# Map Markers + Pro Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add start/end pins to the route map and turn the ride chat into a WhatsApp/Instagram-style experience (avatars + grouping, timestamps + day dividers, photo sending).

**Architecture:** Stream A adds marker overlays to the pure `staticMapUrl` builder, consumed by `RouteMap`. Stream B widens the messaging schema for image messages, enriches the chat view-model with avatar + image fields, adds a pure `decorateMessages` layout function (dividers + grouping), and rewrites the chat screen's render path. Thin screens + pure logic + react-query, matching the existing codebase.

**Tech Stack:** Expo Router + React Native (+ react-native-web), TypeScript, Supabase (Postgres + RLS + Storage), @tanstack/react-query, expo-image, expo-image-picker, Jest + @testing-library/react-native.

## Global Constraints

- Node 20.19+ / 22 / 24 (RN 0.85). Code lives only in `Git/Hillwise/`.
- Theme via `useTheme()` colors — never hardcode colors in components.
- Marker colors: start `16A34A` (green), end `DC2626` (red) — hex without `#`.
- Image storage bucket: `chat-images`, path `{threadId}/{ts}.jpg`, public read.
- TDD: failing test first, run it red, implement, run green, commit.
- No `Co-Authored-By` trailer in commits.

## File Structure

- `src/lib/static-map.ts` — add `markers` option (Stream A).
- `src/components/route-map.tsx` — pass start/end markers (Stream A).
- `supabase/migrations/0009_chat_images_kind.sql` — kind `'image'`, insert policy, bucket (B).
- `src/lib/message-types.ts` — `ChatMessage` + `senderAvatarUrl`, `imageUrl` (B).
- `src/lib/chat-format.ts` — map new fields + image URL (B).
- `src/lib/messages.ts` — avatar join + `sendImageMessage` (B).
- `src/lib/chat-view.ts` (new) — `decorateMessages`, `formatDayDivider` (B).
- `src/app/chat/[threadId].tsx` — rewrite render path (B).

Streams A and B are file-disjoint and run in parallel. Within B: Task B1 (schema) → B2 (types) → {B3 data, B4 pure logic} parallel → B5 UI.

---

## Stream A — Map markers

### Task A1: `staticMapUrl` markers

**Files:**
- Modify: `src/lib/static-map.ts`
- Test: `src/lib/__tests__/static-map.test.ts`

**Interfaces:**
- Produces: `StaticMapOptions.markers?: { lngLat: LngLat; color: string }[]` — `color` is hex without `#`. Markers render as `pin-s+{color}({lng},{lat})` overlays placed before the geojson overlay.

- [ ] **Step 1: Write the failing test** (append to existing test file)

```ts
import { staticMapUrl } from '@/lib/static-map';

test('markers render as pin overlays before the geojson overlay', () => {
  const coords = [
    { lng: -122.4, lat: 37.7 },
    { lng: -122.41, lat: 37.71 },
  ];
  const url = staticMapUrl(coords, {
    token: 'tok',
    markers: [
      { lngLat: coords[0], color: '16A34A' },
      { lngLat: coords[1], color: 'DC2626' },
    ],
  });
  expect(url).toContain('pin-s+16A34A(-122.4,37.7)');
  expect(url).toContain('pin-s+DC2626(-122.41,37.71)');
  // pins come before the geojson overlay
  expect(url.indexOf('pin-s+16A34A')).toBeLessThan(url.indexOf('geojson('));
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npx jest static-map -t "markers render"`
Expected: FAIL (markers not in URL).

- [ ] **Step 3: Implement**

In `StaticMapOptions` add:
```ts
  markers?: { lngLat: LngLat; color: string }[];
```
In `staticMapUrl`, after `const overlay = ...` and before the `return`, build a combined overlay:
```ts
  const round5 = (n: number) => Math.round(n * 1e5) / 1e5; // already defined above; reuse it
  const pins = (opts.markers ?? [])
    .map((m) => `pin-s+${m.color}(${round5(m.lngLat.lng)},${round5(m.lngLat.lat)})`)
    .join(',');
  const overlays = pins ? `${pins},${overlay}` : overlay;
```
Change the return to use `overlays` instead of `overlay`:
```ts
  return (
    `https://api.mapbox.com/styles/v1/${style}/static/${overlays}` +
    `/auto/${width}x${height}@2x?padding=40&access_token=${opts.token}`
  );
```
Note: `round5` is already declared earlier in the function — do NOT redeclare it; reuse the existing one. (The test coords round to themselves.)

- [ ] **Step 4: Run tests, verify green**

Run: `npx jest static-map`
Expected: PASS (all static-map tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/static-map.ts src/lib/__tests__/static-map.test.ts
git commit -m "feat(map): pin overlays in staticMapUrl"
```

### Task A2: RouteMap passes start/end pins

**Files:**
- Modify: `src/components/route-map.tsx`

**Interfaces:**
- Consumes: `staticMapUrl(..., { markers })` from Task A1.

- [ ] **Step 1: Implement** (no separate unit test — RouteMap is a thin wrapper; verified in browser)

In `route-map.tsx`, where `uri` is built, add markers from the endpoints:
```ts
  const start = coordinates[0];
  const end = coordinates[coordinates.length - 1];
  const uri = staticMapUrl(coordinates, {
    token: MAPBOX_TOKEN,
    width: 640,
    height: Math.round(height * 2),
    segments,
    markers: [
      { lngLat: start, color: '16A34A' },
      { lngLat: end, color: 'DC2626' },
    ],
  });
```
(`coordinates.length === 0` already returns the placeholder earlier, so `start`/`end` are safe.)

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/route-map.tsx
git commit -m "feat(map): show start (green) + end (red) pins on route map"
```

---

## Stream B — Pro chat

### Task B1: Migration — image kind, insert policy, bucket

**Files:**
- Create: `supabase/migrations/0009_chat_images_kind.sql`

**Interfaces:**
- Produces: `messages.kind` accepts `'image'`; authenticated users may insert `kind in ('text','image')`; public bucket `chat-images`.

- [ ] **Step 1: Write the migration**

```sql
-- 0009: allow image messages + a public chat-images storage bucket.

-- Widen the kind check to include 'image'.
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages
  add constraint messages_kind_check check (kind in ('text','system','image'));

-- Sender insert policy (0007 allowed only kind='text'); allow images too.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and kind in ('text','image')
    and public.can_access_thread(thread_id, auth.uid())
  );

-- Public bucket for chat images.
insert into storage.buckets (id, name, public)
  values ('chat-images', 'chat-images', true)
  on conflict (id) do nothing;

-- Public read; authenticated upload. ponytail: any authed user may upload;
-- message-row RLS gates who can read the URL. Tighten to thread members if abused.
drop policy if exists chat_images_read on storage.objects;
create policy chat_images_read on storage.objects for select
  using (bucket_id = 'chat-images');

drop policy if exists chat_images_insert on storage.objects;
create policy chat_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images');
```

Note: the exact `messages_insert` policy name/body in 0007 is at line 65 (`with check (sender_id = auth.uid() and kind = 'text')`, plus the thread-access check). Open `supabase/migrations/0007_messaging.sql` and copy the original `with check` predicate verbatim, then add `'image'` to the `kind in (...)` list, so this migration's policy matches the original except for the widened kind. If 0007 names the policy differently than `messages_insert`, use that exact name in the `drop policy` + `create policy`.

- [ ] **Step 2: Apply to live Supabase**

Use the Supabase MCP `apply_migration` (name `0009_chat_images_kind`) with the SQL above, OR `supabase db push` if the CLI is linked. Confirm no error.

- [ ] **Step 3: Regenerate types**

Run the project's type-generation (same command used for prior migrations, e.g. Supabase MCP `generate_typescript_types` → write to `src/lib/database.types.ts`). Confirm `tsc --noEmit` still clean.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0009_chat_images_kind.sql src/lib/database.types.ts
git commit -m "feat(db): 0009 image messages (kind + insert policy) + chat-images bucket"
```

### Task B2: ChatMessage gains avatar + image fields

**Files:**
- Modify: `src/lib/message-types.ts`

**Interfaces:**
- Produces: `ChatMessage.kind: 'text' | 'system' | 'image'`, `ChatMessage.senderAvatarUrl: string | null`, `ChatMessage.imageUrl: string | null`.

- [ ] **Step 1: Implement** (type-only; verified by B3/B4 tests + tsc)

Edit `ChatMessage`:
```ts
export type ChatMessage = {
  id: string;
  threadId: string;
  senderId: string | null; // null = system
  kind: 'text' | 'system' | 'image';
  body: string;
  imageUrl: string | null; // set when kind === 'image'
  createdAt: string;
  mine: boolean;
  senderName: string | null; // null for system messages
  senderAvatarUrl: string | null;
};
```

- [ ] **Step 2: Commit** (commit together with B3 since tsc will fail until chat-format sets the new fields — proceed to B3, then commit both)

### Task B3: chat-format maps avatar + image

**Files:**
- Modify: `src/lib/chat-format.ts`
- Test: `src/lib/__tests__/chat-format.test.ts` (create if absent)

**Interfaces:**
- Consumes: `ChatMessage` shape from B2.
- Produces: `messageRowToChat` sets `senderAvatarUrl` from `profiles.avatar_url`; for `kind === 'image'` sets `imageUrl = body`, else `null`.

- [ ] **Step 1: Write the failing test**

```ts
import { messageRowToChat, type MessageRow } from '@/lib/chat-format';

const base: MessageRow = {
  id: 'm1', thread_id: 't1', sender_id: 'u1', kind: 'text', body: 'hi',
  created_at: '2026-06-26T10:00:00Z',
  profiles: { full_name: 'Ada', username: 'ada', avatar_url: 'http://x/a.jpg' },
};

test('maps sender avatar', () => {
  const m = messageRowToChat(base, 'me');
  expect(m.senderAvatarUrl).toBe('http://x/a.jpg');
  expect(m.imageUrl).toBeNull();
});

test('image message exposes imageUrl from body', () => {
  const m = messageRowToChat({ ...base, kind: 'image', body: 'http://x/pic.jpg' }, 'me');
  expect(m.kind).toBe('image');
  expect(m.imageUrl).toBe('http://x/pic.jpg');
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npx jest chat-format`
Expected: FAIL (avatar_url not on type / fields undefined).

- [ ] **Step 3: Implement**

Update `MessageRow`:
```ts
export type MessageRow = {
  id: string;
  thread_id: string;
  sender_id: string | null;
  kind: 'text' | 'system' | 'image';
  body: string;
  created_at: string;
  profiles?: { full_name: string | null; username: string | null; avatar_url: string | null } | null;
};
```
Update `messageRowToChat` return to add:
```ts
    kind: row.kind,
    imageUrl: row.kind === 'image' ? row.body : null,
    senderAvatarUrl: row.profiles?.avatar_url ?? null,
```
(keep the existing fields; `senderName` logic unchanged.)

- [ ] **Step 4: Run tests, verify green**

Run: `npx jest chat-format` then `npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit** (B2 + B3 together)

```bash
git add src/lib/message-types.ts src/lib/chat-format.ts src/lib/__tests__/chat-format.test.ts
git commit -m "feat(chat): chat view-model carries sender avatar + image url"
```

### Task B4: `decorateMessages` + `formatDayDivider` (pure)

**Files:**
- Create: `src/lib/chat-view.ts`
- Test: `src/lib/__tests__/chat-view.test.ts`

**Interfaces:**
- Consumes: `ChatMessage` from B2.
- Produces:
  ```ts
  export type ChatRow =
    | { type: 'divider'; id: string; label: string }
    | { type: 'message'; msg: ChatMessage; showName: boolean; showAvatar: boolean; showTail: boolean };
  export function decorateMessages(msgs: ChatMessage[], now?: Date): ChatRow[];
  export function formatDayDivider(iso: string, now?: Date): string;
  ```
  Rules: a divider precedes the first message and every calendar-day change. `showName`/`showAvatar` = true on the first message of a consecutive same-sender run (incoming only — `mine` messages get `false`, system messages get all-false). `showTail` = true when the next row is a divider, a different sender, or end of list.

- [ ] **Step 1: Write the failing tests**

```ts
import { decorateMessages, formatDayDivider, type ChatRow } from '@/lib/chat-view';
import type { ChatMessage } from '@/lib/message-types';

function msg(over: Partial<ChatMessage>): ChatMessage {
  return {
    id: Math.random().toString(), threadId: 't', senderId: 'u1', kind: 'text',
    body: 'x', imageUrl: null, createdAt: '2026-06-26T10:00:00Z', mine: false,
    senderName: 'Ada', senderAvatarUrl: null, ...over,
  };
}

test('inserts a divider before the first message', () => {
  const rows = decorateMessages([msg({ id: 'a' })], new Date('2026-06-26T12:00:00Z'));
  expect(rows[0].type).toBe('divider');
  expect(rows[1]).toMatchObject({ type: 'message', showName: true, showAvatar: true });
});

test('groups a same-sender run: name only on first, tail only on last', () => {
  const rows = decorateMessages(
    [
      msg({ id: 'a', createdAt: '2026-06-26T10:00:00Z' }),
      msg({ id: 'b', createdAt: '2026-06-26T10:01:00Z' }),
    ],
    new Date('2026-06-26T12:00:00Z'),
  ).filter((r): r is Extract<ChatRow, { type: 'message' }> => r.type === 'message');
  expect(rows[0].showName).toBe(true);
  expect(rows[0].showTail).toBe(false);
  expect(rows[1].showName).toBe(false);
  expect(rows[1].showTail).toBe(true);
});

test('my messages never show name or avatar', () => {
  const rows = decorateMessages([msg({ id: 'a', mine: true })], new Date('2026-06-26T12:00:00Z'));
  const m = rows.find((r) => r.type === 'message') as Extract<ChatRow, { type: 'message' }>;
  expect(m.showName).toBe(false);
  expect(m.showAvatar).toBe(false);
});

test('new calendar day inserts a divider between messages', () => {
  const rows = decorateMessages(
    [
      msg({ id: 'a', createdAt: '2026-06-25T10:00:00Z' }),
      msg({ id: 'b', createdAt: '2026-06-26T10:00:00Z' }),
    ],
    new Date('2026-06-26T12:00:00Z'),
  );
  expect(rows.filter((r) => r.type === 'divider').length).toBe(2);
});

test('formatDayDivider: today / yesterday / older', () => {
  const now = new Date('2026-06-26T12:00:00Z');
  expect(formatDayDivider('2026-06-26T09:00:00Z', now)).toBe('Today');
  expect(formatDayDivider('2026-06-25T09:00:00Z', now)).toBe('Yesterday');
  expect(formatDayDivider('2026-06-20T09:00:00Z', now)).toMatch(/Jun 20/);
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npx jest chat-view`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

```ts
// Pure chat layout: turns a flat message list into rows with day dividers and
// WhatsApp-style grouping flags. No React, no I/O — unit-tested.
import type { ChatMessage } from '@/lib/message-types';

export type ChatRow =
  | { type: 'divider'; id: string; label: string }
  | { type: 'message'; msg: ChatMessage; showName: boolean; showAvatar: boolean; showTail: boolean };

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatDayDivider(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const todayKey = dayKey(now.toISOString());
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  if (dayKey(iso) === todayKey) return 'Today';
  if (dayKey(iso) === dayKey(yest.toISOString())) return 'Yesterday';
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function decorateMessages(msgs: ChatMessage[], now: Date = new Date()): ChatRow[] {
  const rows: ChatRow[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const prev = msgs[i - 1];
    const next = msgs[i + 1];
    const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
    if (newDay) {
      rows.push({ type: 'divider', id: `d-${m.id}`, label: formatDayDivider(m.createdAt, now) });
    }
    const isSystem = m.kind === 'system';
    const firstOfRun = newDay || !prev || prev.senderId !== m.senderId;
    const nextNewDay = !next || dayKey(next.createdAt) !== dayKey(m.createdAt);
    const lastOfRun = nextNewDay || !next || next.senderId !== m.senderId;
    const incoming = !m.mine && !isSystem;
    rows.push({
      type: 'message',
      msg: m,
      showName: incoming && firstOfRun,
      showAvatar: incoming && lastOfRun, // avatar sits at the bottom of a run (WhatsApp)
      showTail: !isSystem && lastOfRun,
    });
  }
  return rows;
}
```
Note: tests check `showAvatar` true on the FIRST of a single-message run — with one message, first === last, so both pass. For multi-message runs the avatar shows on the last (bottom-aligned). Both single-message tests above hold.

- [ ] **Step 4: Run tests, verify green**

Run: `npx jest chat-view`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/chat-view.ts src/lib/__tests__/chat-view.test.ts
git commit -m "feat(chat): pure decorateMessages (dividers + grouping) + formatDayDivider"
```

### Task B5: data layer — avatar join + sendImageMessage

**Files:**
- Modify: `src/lib/messages.ts`

**Interfaces:**
- Consumes: `chat-images` bucket (B1), `MessageRow` avatar field (B3).
- Produces: `listMessages` includes `avatar_url`; `sendImageMessage(threadId: string, senderId: string, uri: string): Promise<void>`.

- [ ] **Step 1: Implement** (data layer hits live Supabase; verified in browser, not unit-tested — matches existing messages.ts which has no unit test)

In `listMessages`, change the select join to include avatar:
```ts
    .select('id, thread_id, sender_id, kind, body, created_at, profiles(full_name, username, avatar_url)')
```
Add the import for supabase storage is already present (`supabase`). Add:
```ts
/** Upload a picked image to chat-images/{threadId}/{ts}.jpg and post it as an image message. */
export async function sendImageMessage(threadId: string, senderId: string, uri: string): Promise<void> {
  const res = await fetch(uri);
  const blob = await res.blob();
  const path = `${threadId}/${Date.now()}.jpg`;
  const { error: upErr } = await supabase.storage
    .from('chat-images')
    .upload(path, blob, { contentType: blob.type || 'image/jpeg' });
  if (upErr) throw upErr;
  const { data } = supabase.storage.from('chat-images').getPublicUrl(path);
  const { error } = await supabase
    .from('messages')
    .insert({ thread_id: threadId, sender_id: senderId, kind: 'image', body: data.publicUrl });
  if (error) throw error;
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add src/lib/messages.ts
git commit -m "feat(chat): join sender avatar + sendImageMessage upload"
```

### Task B6: chat screen rewrite (UI)

**Files:**
- Modify: `src/app/chat/[threadId].tsx`

**Interfaces:**
- Consumes: `decorateMessages`/`ChatRow` (B4), `sendImageMessage` (B5), `Avatar` (`@/components/ui/avatar`), expo-image-picker, expo-image.

- [ ] **Step 1: Implement**

Add imports:
```ts
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Pressable } from 'react-native';
import { Avatar } from '@/components/ui/avatar';
import { decorateMessages, type ChatRow } from '@/lib/chat-view';
import { listMessages, sendImageMessage, sendMessage, subscribeToThread } from '@/lib/messages';
```
Build rows from the query data:
```ts
  const rows = decorateMessages(messages ?? []);
```
Add an image-send mutation + handler:
```ts
  const imageMutation = useMutation({
    mutationFn: (uri: string) => sendImageMessage(threadId, session!.user.id, uri),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['messages', threadId] }),
  });

  async function handleAttach() {
    if (!session) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;
    imageMutation.mutate(result.assets[0].uri);
  }
```
Replace the FlatList to render `ChatRow`:
```ts
          <FlatList
            ref={listRef as never}
            style={styles.flex}
            data={rows}
            keyExtractor={(r) => (r.type === 'divider' ? r.id : r.msg.id)}
            renderItem={renderRow}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          />
```
Change `listRef` type to `FlatList<ChatRow>`:
```ts
  const listRef = useRef<FlatList<ChatRow>>(null);
```
Replace `renderItem` with `renderRow`:
```ts
  function renderRow({ item }: { item: ChatRow }) {
    if (item.type === 'divider') {
      return (
        <View style={styles.dividerRow}>
          <Text style={[styles.dividerText, { color: colors.textSecondary, backgroundColor: colors.backgroundElement }]}>
            {item.label}
          </Text>
        </View>
      );
    }
    const { msg, showName, showAvatar, showTail } = item;
    if (msg.kind === 'system') {
      return <Text style={[styles.systemText, { color: colors.textSecondary }]}>{msg.body}</Text>;
    }
    const time = new Date(msg.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return (
      <View style={[styles.row, msg.mine ? styles.rowMine : styles.rowTheirs]}>
        {!msg.mine && (
          <View style={styles.gutter}>
            {showAvatar && <Avatar url={msg.senderAvatarUrl} name={msg.senderName} size={28} />}
          </View>
        )}
        <View style={styles.bubbleCol}>
          {showName && !msg.mine && (
            <Text style={[styles.senderName, { color: colors.textSecondary }]}>{msg.senderName}</Text>
          )}
          <View style={[styles.bubble, { backgroundColor: msg.mine ? colors.accent : colors.backgroundElement }]}>
            {msg.kind === 'image' && msg.imageUrl ? (
              <Image source={{ uri: msg.imageUrl }} style={styles.image} contentFit="cover" transition={150} />
            ) : (
              <Text style={{ color: msg.mine ? colors.accentText : colors.text }}>{msg.body}</Text>
            )}
          </View>
          {showTail && (
            <Text style={[styles.time, { color: colors.textSecondary }, msg.mine ? styles.timeMine : styles.timeTheirs]}>
              {time}
            </Text>
          )}
        </View>
      </View>
    );
  }
```
Add an attach button to the composer (left of the field):
```ts
        <View style={styles.composer}>
          <Pressable accessibilityLabel="Attach photo" onPress={handleAttach} style={styles.attach}>
            <Text style={{ fontSize: 22 }}>📎</Text>
          </Pressable>
          <View style={styles.composerField}>
            <TextField label="" value={body} onChangeText={setBody} placeholder="Message" />
          </View>
          <Button label="Send" onPress={handleSend} disabled={sendMutation.isPending || !body.trim()} loading={sendMutation.isPending} style={styles.sendButton} />
        </View>
```
Replace the styles block's row/bubble entries with (keep `flex`, `listContent`, `emptyWrap`, `systemText`, `composer`, `composerField`, `sendButton`):
```ts
  row: { flexDirection: 'row', maxWidth: '85%', gap: Spacing.one, marginBottom: 2 },
  rowMine: { alignSelf: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start' },
  gutter: { width: 28, justifyContent: 'flex-end' },
  bubbleCol: { flexShrink: 1 },
  senderName: { fontSize: 12, marginBottom: 2, marginLeft: Spacing.two },
  bubble: { borderRadius: 16, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  image: { width: 200, height: 200, borderRadius: 10 },
  time: { fontSize: 11, marginTop: 2 },
  timeMine: { alignSelf: 'flex-end', marginRight: Spacing.one },
  timeTheirs: { alignSelf: 'flex-start', marginLeft: Spacing.two },
  dividerRow: { alignItems: 'center', marginVertical: Spacing.two },
  dividerText: { fontSize: 12, paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  attach: { height: 50, width: 40, alignItems: 'center', justifyContent: 'center' },
```
Remove the old `bubbleRow*`, `senderName` (old), `bubble` (old) entries if duplicated, and the old `renderItem`.

- [ ] **Step 2: Typecheck + tests**

Run: `npx tsc --noEmit && npx jest`
Expected: clean, all green.

- [ ] **Step 3: Commit**

```bash
git add src/app/chat/[threadId].tsx
git commit -m "feat(chat): WhatsApp-style bubbles — avatars, grouping, timestamps, day dividers, photo send"
```

---

## Task V: Verification

- [ ] `npx tsc --noEmit` clean.
- [ ] `npx jest` all green.
- [ ] `npm run export:web` succeeds.
- [ ] Browser (signed in): open a ride's group chat — send text + a photo; see grouped bubbles with avatar + name, per-message time, a day divider, and the image renders. Open a ride detail — route map shows a green start pin + red end pin.
- [ ] Commit any fixes.

## Self-review (done while writing)
- Spec coverage: markers (A1/A2), image schema+policy (B1), avatar+image view-model (B2/B3), grouping+dividers (B4), upload+join (B5), pro UI (B6), post-nav unchanged (documented). All covered.
- Insert-policy widening (0007 line 65 `kind='text'`) explicitly handled in B1 — the gotcha that would otherwise silently reject image sends.
- Types consistent: `ChatRow`, `decorateMessages`, `sendImageMessage`, `senderAvatarUrl`, `imageUrl` used identically across B2–B6.
