# Route Social Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Comment / Save / Share action row to routes, turning a saved route into a shareable social object with public-read sharing, flat per-route comments, and bookmark-another-rider's-route.

**Architecture:** A new migration (`0013`) adds an `is_public` flag + public-read policy to `saved_routes`, plus `route_comments` and `saved_route_bookmarks` tables. Thin data-access modules mirror the existing `saved-rides.ts` pattern. A new `route-actions.tsx` component mirrors `ride-actions.tsx`; the route detail screen is restructured into a nested folder so it can host a `comments` sub-route.

**Tech Stack:** Expo Router, React Native, TypeScript, `@tanstack/react-query`, Supabase (Postgres + RLS), Jest + `@testing-library/react-native`.

## Global Constraints

- Node ≥ 22.
- Supabase project ref `rsjchyjyhxbpssfzobzf` (free tier). MCP runs unauthed — apply SQL via the Management API with `$SUPABASE_ACCESS_TOKEN` (curl), regen types from the same token.
- All Supabase data access imports the shared client: `import { supabase } from '@/lib/supabase';`.
- `SavedRoute` type = `Database['public']['Tables']['saved_routes']['Row']` (from `@/lib/saved-route-view`).
- Lib tests mock `@/lib/supabase` per the existing pattern in `src/lib/__tests__/routes.test.ts`.
- Keep the full suite green (122 tests today), `npm run typecheck` clean, `npm run export:web` green.
- Plain commits — no `Co-Authored-By` trailer.

---

### Task 1: Migration 0013 — shareable routes, comments, bookmarks

**Files:**
- Create: `supabase/migrations/0013_route_social.sql`
- Modify: `src/lib/database.types.ts` (regenerated)

**Interfaces:**
- Produces (DB tables/columns later tasks rely on):
  - `saved_routes.is_public boolean not null default false`
  - `route_comments(id uuid, route_id uuid, user_id uuid, body text, created_at timestamptz)`
  - `saved_route_bookmarks(user_id uuid, route_id uuid, created_at timestamptz)` pk `(user_id, route_id)`

- [ ] **Step 1: Write the migration file**

Create `supabase/migrations/0013_route_social.sql`:

```sql
-- 0013: shareable routes — public flag, comments, bookmarks.

-- 1. Make a saved route shareable (private by default).
alter table public.saved_routes
  add column if not exists is_public boolean not null default false;

-- RLS policies OR together: the existing "Users manage their own saved routes"
-- (for all) policy keeps owner access; this adds read access for everyone else,
-- but only to routes the owner has shared.
drop policy if exists saved_routes_public_select on public.saved_routes;
create policy saved_routes_public_select
  on public.saved_routes for select to authenticated
  using (is_public);

-- 2. Flat per-route comments.
create table if not exists public.route_comments (
  id         uuid primary key default gen_random_uuid(),
  route_id   uuid not null references public.saved_routes(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

alter table public.route_comments enable row level security;

drop policy if exists route_comments_select on public.route_comments;
create policy route_comments_select on public.route_comments for select to authenticated
  using (exists (
    select 1 from public.saved_routes r
    where r.id = route_id and (r.is_public or r.user_id = auth.uid())
  ));

drop policy if exists route_comments_insert on public.route_comments;
create policy route_comments_insert on public.route_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.saved_routes r
    where r.id = route_id and (r.is_public or r.user_id = auth.uid())
  ));

drop policy if exists route_comments_delete on public.route_comments;
create policy route_comments_delete on public.route_comments for delete to authenticated
  using (user_id = auth.uid());

create index if not exists route_comments_route_idx
  on public.route_comments (route_id, created_at);

-- 3. Bookmark another rider's public route (mirror of saved_rides).
create table if not exists public.saved_route_bookmarks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  route_id   uuid not null references public.saved_routes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, route_id)
);

alter table public.saved_route_bookmarks enable row level security;

drop policy if exists saved_route_bookmarks_select on public.saved_route_bookmarks;
create policy saved_route_bookmarks_select on public.saved_route_bookmarks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists saved_route_bookmarks_insert on public.saved_route_bookmarks;
create policy saved_route_bookmarks_insert on public.saved_route_bookmarks
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists saved_route_bookmarks_delete on public.saved_route_bookmarks;
create policy saved_route_bookmarks_delete on public.saved_route_bookmarks
  for delete to authenticated using (user_id = auth.uid());
```

- [ ] **Step 2: Apply the migration via the Management API**

Run (requires `$SUPABASE_ACCESS_TOKEN` in the environment):

```bash
curl -sS -X POST \
  "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' supabase/migrations/0013_route_social.sql)"
```

Expected: HTTP 200, JSON `[]` (DDL returns no rows). No error object.

- [ ] **Step 3: Verify the schema landed**

```bash
curl -sS -X POST \
  "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"query":"select table_name from information_schema.tables where table_name in ('"'"'route_comments'"'"','"'"'saved_route_bookmarks'"'"');"}'
```

Expected: both `route_comments` and `saved_route_bookmarks` returned.

- [ ] **Step 4: Regenerate typed client**

```bash
SUPABASE_ACCESS_TOKEN=$SUPABASE_ACCESS_TOKEN \
  npx supabase gen types typescript --project-id rsjchyjyhxbpssfzobzf \
  > src/lib/database.types.ts
```

- [ ] **Step 5: Verify types + compile**

Run: `npm run typecheck`
Expected: PASS (0 errors). Confirm `src/lib/database.types.ts` now contains `route_comments`, `saved_route_bookmarks`, and `is_public` on `saved_routes`:

Run: `grep -E "route_comments|saved_route_bookmarks|is_public" src/lib/database.types.ts`
Expected: all three present.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0013_route_social.sql src/lib/database.types.ts
git commit -m "feat(db): 0013 shareable routes — is_public, route_comments, saved_route_bookmarks + RLS"
```

---

### Task 2: `saved-route-bookmarks.ts` — bookmark data access

**Files:**
- Create: `src/lib/saved-route-bookmarks.ts`
- Test: `src/lib/__tests__/saved-route-bookmarks.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/lib/supabase`; table `saved_route_bookmarks` (Task 1).
- Produces:
  - `isRouteBookmarked(userId: string, routeId: string): Promise<boolean>`
  - `bookmarkRoute(userId: string, routeId: string): Promise<void>`
  - `unbookmarkRoute(userId: string, routeId: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/saved-route-bookmarks.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { route_id: 'rt1' }, error: null });
  const eq2 = jest.fn(() => ({ maybeSingle }));
  const eq1 = jest.fn(() => ({ eq: eq2, maybeSingle }));
  const select = jest.fn(() => ({ eq: eq1 }));
  const insert = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, select, insert, del } };
});

import { bookmarkRoute, isRouteBookmarked, unbookmarkRoute } from '@/lib/saved-route-bookmarks';

describe('saved-route-bookmarks', () => {
  it('isRouteBookmarked returns true when a row exists', async () => {
    const { __mocks } = require('@/lib/supabase');
    const result = await isRouteBookmarked('u1', 'rt1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_route_bookmarks');
    expect(result).toBe(true);
  });

  it('bookmarkRoute inserts the user/route pair', async () => {
    const { __mocks } = require('@/lib/supabase');
    await bookmarkRoute('u1', 'rt1');
    expect(__mocks.insert).toHaveBeenCalledWith({ user_id: 'u1', route_id: 'rt1' });
  });

  it('unbookmarkRoute deletes without throwing', async () => {
    await expect(unbookmarkRoute('u1', 'rt1')).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/lib/__tests__/saved-route-bookmarks.test.ts`
Expected: FAIL — cannot find module `@/lib/saved-route-bookmarks`.

- [ ] **Step 3: Write minimal implementation**

Create `src/lib/saved-route-bookmarks.ts`:

```typescript
// Bookmark (save) another rider's public route. Mirror of saved-rides.ts.
import { supabase } from '@/lib/supabase';

export async function bookmarkRoute(userId: string, routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_route_bookmarks')
    .insert({ user_id: userId, route_id: routeId });
  if (error) throw error;
}

export async function unbookmarkRoute(userId: string, routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_route_bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('route_id', routeId);
  if (error) throw error;
}

export async function isRouteBookmarked(userId: string, routeId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('saved_route_bookmarks')
    .select('route_id')
    .eq('user_id', userId)
    .eq('route_id', routeId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/lib/__tests__/saved-route-bookmarks.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/saved-route-bookmarks.ts src/lib/__tests__/saved-route-bookmarks.test.ts
git commit -m "feat(routes): saved-route bookmark data access"
```

---

### Task 3: `routes.ts` — `setRouteShared` + `listBookmarkedRoutes`

**Files:**
- Modify: `src/lib/routes.ts`
- Test: `src/lib/__tests__/routes-social.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/lib/supabase`; `SavedRoute` from `@/lib/saved-route-view`; `saved_routes.is_public`, `saved_route_bookmarks` (Task 1).
- Produces:
  - `setRouteShared(routeId: string): Promise<void>`
  - `listBookmarkedRoutes(userId: string): Promise<SavedRoute[]>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/routes-social.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  const updEq = jest.fn().mockResolvedValue({ error: null });
  const update = jest.fn(() => ({ eq: updEq }));
  const order = jest.fn().mockResolvedValue({
    data: [{ saved_routes: { id: 'rt1', origin_label: 'A', dest_label: 'B' } }],
    error: null,
  });
  const selEq = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ eq: selEq }));
  const from = jest.fn(() => ({ update, select }));
  return { supabase: { from }, __mocks: { from, update, updEq, select } };
});

import { listBookmarkedRoutes, setRouteShared } from '@/lib/routes';

describe('routes social', () => {
  it('setRouteShared flips is_public on the route', async () => {
    const { __mocks } = require('@/lib/supabase');
    await setRouteShared('rt1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_routes');
    expect(__mocks.update).toHaveBeenCalledWith({ is_public: true });
    expect(__mocks.updEq).toHaveBeenCalledWith('id', 'rt1');
  });

  it('listBookmarkedRoutes unwraps the joined saved_routes rows', async () => {
    const { __mocks } = require('@/lib/supabase');
    const rows = await listBookmarkedRoutes('u1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_route_bookmarks');
    expect(rows).toEqual([{ id: 'rt1', origin_label: 'A', dest_label: 'B' }]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/lib/__tests__/routes-social.test.ts`
Expected: FAIL — `setRouteShared` / `listBookmarkedRoutes` not exported.

- [ ] **Step 3: Write minimal implementation**

Append to `src/lib/routes.ts` (after `listSavedRoutes`):

```typescript
export async function setRouteShared(routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_routes')
    .update({ is_public: true })
    .eq('id', routeId);
  if (error) throw new Error(error.message);
}

export async function listBookmarkedRoutes(userId: string): Promise<SavedRoute[]> {
  const { data, error } = await supabase
    .from('saved_route_bookmarks')
    .select('saved_routes(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => (row as { saved_routes: SavedRoute | null }).saved_routes)
    .filter((r): r is SavedRoute => r != null);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/lib/__tests__/routes-social.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/routes.ts src/lib/__tests__/routes-social.test.ts
git commit -m "feat(routes): setRouteShared + listBookmarkedRoutes"
```

---

### Task 4: `route-comments.ts` — comment data access

**Files:**
- Create: `src/lib/route-comments.ts`
- Test: `src/lib/__tests__/route-comments.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/lib/supabase`; tables `route_comments`, `profiles` (existing). Author display info is fetched in a second query (mirrors the separate `profiles` fetch in `src/lib/messages.ts`) to avoid relying on a PostgREST embed FK.
- Produces:
  - `type RouteComment = { id: string; body: string; createdAt: string; userId: string; authorName: string; avatarUrl: string | null }`
  - `listRouteComments(routeId: string): Promise<RouteComment[]>`
  - `addRouteComment(routeId: string, userId: string, body: string): Promise<void>`
  - `deleteRouteComment(id: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/route-comments.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  // comments query: from('route_comments').select(...).eq(...).order(...)
  const order = jest.fn().mockResolvedValue({
    data: [{ id: 'c1', body: 'nice climb', created_at: 't0', user_id: 'u1' }],
    error: null,
  });
  const commentsEq = jest.fn(() => ({ order }));
  // profiles query: from('profiles').select(...).in(...)
  const inFn = jest.fn().mockResolvedValue({
    data: [{ id: 'u1', full_name: 'Ada', username: 'ada', avatar_url: null }],
    error: null,
  });
  const insert = jest.fn().mockResolvedValue({ error: null });
  const delEq = jest.fn().mockResolvedValue({ error: null });
  const select = jest.fn((cols: string) =>
    cols.includes('body') ? { eq: commentsEq } : { in: inFn },
  );
  const from = jest.fn(() => ({ select, insert, delete: jest.fn(() => ({ eq: delEq })) }));
  return { supabase: { from }, __mocks: { from, insert, inFn } };
});

import { addRouteComment, listRouteComments } from '@/lib/route-comments';

describe('route-comments', () => {
  it('listRouteComments merges author name from profiles', async () => {
    const rows = await listRouteComments('rt1');
    expect(rows).toEqual([
      { id: 'c1', body: 'nice climb', createdAt: 't0', userId: 'u1', authorName: 'Ada', avatarUrl: null },
    ]);
  });

  it('addRouteComment inserts route/user/body', async () => {
    const { __mocks } = require('@/lib/supabase');
    await addRouteComment('rt1', 'u1', 'hello');
    expect(__mocks.from).toHaveBeenCalledWith('route_comments');
    expect(__mocks.insert).toHaveBeenCalledWith({ route_id: 'rt1', user_id: 'u1', body: 'hello' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/lib/__tests__/route-comments.test.ts`
Expected: FAIL — cannot find module `@/lib/route-comments`.

- [ ] **Step 3: Write minimal implementation**

Create `src/lib/route-comments.ts`:

```typescript
// Flat per-route comments. Author display info fetched in a second profiles
// query (same approach as src/lib/messages.ts) rather than a PostgREST embed.
import { supabase } from '@/lib/supabase';

export type RouteComment = {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  authorName: string;
  avatarUrl: string | null;
};

export async function listRouteComments(routeId: string): Promise<RouteComment[]> {
  const { data: rows, error } = await supabase
    .from('route_comments')
    .select('id, body, created_at, user_id')
    .eq('route_id', routeId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const comments = rows ?? [];

  const ids = [...new Set(comments.map((c) => c.user_id))];
  const authors = new Map<string, { name: string; avatar: string | null }>();
  if (ids.length > 0) {
    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url')
      .in('id', ids);
    if (pErr) throw pErr;
    for (const p of profiles ?? []) {
      authors.set(p.id, { name: p.full_name ?? p.username ?? 'Rider', avatar: p.avatar_url });
    }
  }

  return comments.map((c) => ({
    id: c.id,
    body: c.body,
    createdAt: c.created_at,
    userId: c.user_id,
    authorName: authors.get(c.user_id)?.name ?? 'Rider',
    avatarUrl: authors.get(c.user_id)?.avatar ?? null,
  }));
}

export async function addRouteComment(routeId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('route_comments')
    .insert({ route_id: routeId, user_id: userId, body });
  if (error) throw error;
}

export async function deleteRouteComment(id: string): Promise<void> {
  const { error } = await supabase.from('route_comments').delete().eq('id', id);
  if (error) throw error;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/lib/__tests__/route-comments.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/route-comments.ts src/lib/__tests__/route-comments.test.ts
git commit -m "feat(routes): route-comments data access"
```

---

### Task 5: `route-actions.tsx` — Comment / Save / Share row

**Files:**
- Create: `src/components/route-actions.tsx`
- Test: `src/components/__tests__/route-actions.test.tsx`

**Interfaces:**
- Consumes: `setRouteShared` (Task 3); `isRouteBookmarked`/`bookmarkRoute`/`unbookmarkRoute` (Task 2); `useTheme`, `useAuth`. Reuses the share-link logic shape from `src/components/ride-actions.tsx`.
- Produces: `RouteActions({ routeId, title, ownerId }: { routeId: string; title: string; ownerId: string }): JSX.Element`
  - Owner (`ownerId === session.user.id`): renders **Comment** + **Share** (2 buttons).
  - Visitor: renders **Comment** + **Save** + **Share** (3 buttons).

- [ ] **Step 1: Write the failing test**

Create `src/components/__tests__/route-actions.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react-native';

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ accent: '#0a0', textSecondary: '#888', border: '#ccc' }) }));
jest.mock('@/lib/saved-route-bookmarks', () => ({
  isRouteBookmarked: jest.fn().mockResolvedValue(false),
  bookmarkRoute: jest.fn(),
  unbookmarkRoute: jest.fn(),
}));
jest.mock('@/lib/routes', () => ({ setRouteShared: jest.fn() }));

const mockAuth = { session: { user: { id: 'owner-1' } } };
jest.mock('@/lib/auth', () => ({ useAuth: () => mockAuth }));

import { RouteActions } from '@/components/route-actions';

const renderWithClient = (ui: React.ReactElement) => {
  const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

describe('<RouteActions />', () => {
  it('owner sees Comment + Share, no Save', () => {
    mockAuth.session.user.id = 'owner-1';
    renderWithClient(<RouteActions routeId="rt1" title="A → B" ownerId="owner-1" />);
    expect(screen.getByLabelText('Comment')).toBeTruthy();
    expect(screen.getByLabelText('Share')).toBeTruthy();
    expect(screen.queryByLabelText('Save')).toBeNull();
  });

  it('visitor sees Comment + Save + Share', () => {
    mockAuth.session.user.id = 'visitor-9';
    renderWithClient(<RouteActions routeId="rt1" title="A → B" ownerId="owner-1" />);
    expect(screen.getByLabelText('Comment')).toBeTruthy();
    expect(screen.getByLabelText('Save')).toBeTruthy();
    expect(screen.getByLabelText('Share')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/components/__tests__/route-actions.test.tsx`
Expected: FAIL — cannot find module `@/components/route-actions`.

- [ ] **Step 3: Write minimal implementation**

Create `src/components/route-actions.tsx`:

```typescript
// Social action row for a route: Comment (open comments), Save (bookmark — visitors
// only), Share (public link). Mirror of ride-actions.tsx.
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Alert, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setRouteShared } from '@/lib/routes';
import { bookmarkRoute, isRouteBookmarked, unbookmarkRoute } from '@/lib/saved-route-bookmarks';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

async function shareLink(routeId: string, title: string) {
  const url = Linking.createURL(`/route/${routeId}`);
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav?.share) await nav.share({ title, url }).catch(() => {});
    else if (nav?.clipboard) {
      await nav.clipboard.writeText(url);
      notify('Link copied', url);
    }
    return;
  }
  await Share.share({ message: `${title} — ${url}`, url });
}

export function RouteActions({ routeId, title, ownerId }: { routeId: string; title: string; ownerId: string }) {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const isOwner = !!userId && userId === ownerId;
  const queryClient = useQueryClient();

  const { data: saved } = useQuery({
    queryKey: ['route-bookmarked', routeId, userId],
    queryFn: () => isRouteBookmarked(userId as string, routeId),
    enabled: !!userId && !isOwner,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      saved ? unbookmarkRoute(userId as string, routeId) : bookmarkRoute(userId as string, routeId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['route-bookmarked', routeId, userId] }),
  });

  const shareMutation = useMutation({
    mutationFn: async () => {
      if (isOwner) await setRouteShared(routeId);
      await shareLink(routeId, title);
    },
    onError: (err) => notify('Could not share', (err as Error).message),
  });

  const action = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    active = false,
  ) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.btn}>
      <Ionicons name={icon} size={20} color={active ? colors.accent : colors.textSecondary} />
      <Text style={[styles.label, { color: active ? colors.accent : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      {action('chatbubble-outline', 'Comment', () => router.push(`/route/${routeId}/comments`))}
      {!isOwner &&
        action(
          saved ? 'bookmark' : 'bookmark-outline',
          saved ? 'Saved' : 'Save',
          () => userId && saveMutation.mutate(),
          !!saved,
        )}
      {action('share-outline', 'Share', () => shareMutation.mutate())}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two },
  label: { fontSize: 14, fontWeight: '600' },
});
```

Note: the visitor "Save" label toggles to "Saved" when bookmarked, so the test asserts `getByLabelText('Save')` only in the default (unbookmarked) mock state — `isRouteBookmarked` is mocked to resolve `false`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/components/__tests__/route-actions.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/route-actions.tsx src/components/__tests__/route-actions.test.tsx
git commit -m "feat(routes): Comment/Save/Share action row component"
```

---

### Task 6: Restructure route detail + mount the action row

**Files:**
- Move: `src/app/route/[id].tsx` → `src/app/route/[id]/index.tsx`
- Modify: `src/app/route/[id]/index.tsx` (mount `<RouteActions>`)

**Interfaces:**
- Consumes: `RouteActions` (Task 5); existing `getSavedRoute` returns a row including `user_id`.

- [ ] **Step 1: Move the file (preserve git history)**

```bash
mkdir -p src/app/route/'[id]'
git mv src/app/route/'[id]'.tsx src/app/route/'[id]'/index.tsx
```

- [ ] **Step 2: Mount the action row**

In `src/app/route/[id]/index.tsx`, add the import near the other component imports:

```typescript
import { RouteActions } from '@/components/route-actions';
```

Then, inside the returned JSX, immediately **after** the `<RouteMap ... />` + elevation block and **before** the `<Button label="Start" ... />`, insert:

```tsx
      <RouteActions routeId={row.id} title={s.title} ownerId={row.user_id} />
```

- [ ] **Step 3: Verify compile + route still resolves**

Run: `npm run typecheck`
Expected: PASS. (`row.user_id` exists on `SavedRoute`; `row.id` is the route id.)

Run: `npx jest`
Expected: full suite PASS (existing 122 + new tests from Tasks 2–5).

- [ ] **Step 4: Commit**

```bash
git add src/app/route
git commit -m "feat(routes): mount action row on route detail (nested route folder)"
```

---

### Task 7: Comments screen

**Files:**
- Create: `src/app/route/[id]/comments.tsx`

**Interfaces:**
- Consumes: `listRouteComments`, `addRouteComment` (Task 4); `useAuth`, `useTheme`, `Screen`, `Button`.

- [ ] **Step 1: Write the screen**

Create `src/app/route/[id]/comments.tsx`:

```tsx
// Flat comment list + compose box for a route.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { addRouteComment, listRouteComments } from '@/lib/route-comments';

export default function RouteComments() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const { data: comments } = useQuery({
    queryKey: ['route-comments', id],
    queryFn: () => listRouteComments(id),
    enabled: !!id,
  });

  const post = useMutation({
    mutationFn: () => addRouteComment(id, userId as string, body.trim()),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['route-comments', id] });
    },
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Comments</Text>

      <FlatList
        data={comments ?? []}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={
          <Text style={{ color: colors.textSecondary }}>No comments yet. Start the conversation.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.comment}>
            <Text style={[styles.author, { color: colors.text }]}>{item.authorName}</Text>
            <Text style={{ color: colors.text }}>{item.body}</Text>
          </View>
        )}
        style={styles.list}
      />

      {userId && (
        <View style={styles.composer}>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Add a comment…"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <Button label="Post" onPress={() => body.trim() && post.mutate()} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '700', marginBottom: Spacing.two },
  list: { flex: 1 },
  comment: { paddingVertical: Spacing.two, gap: 2 },
  author: { fontWeight: '700' },
  composer: { gap: Spacing.two, paddingTop: Spacing.two },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: Spacing.two },
});
```

- [ ] **Step 2: Verify compile**

Run: `npm run typecheck`
Expected: PASS. Confirm `Button` accepts `label` + `onPress` (matches its use in `src/app/route/[id]/index.tsx`); `Screen` is the same wrapper used by `saved-routes.tsx`.

- [ ] **Step 3: Commit**

```bash
git add src/app/route/'[id]'/comments.tsx
git commit -m "feat(routes): route comments screen (list + compose)"
```

---

### Task 8: Surface bookmarks on Saved routes

**Files:**
- Modify: `src/app/saved-routes.tsx`

**Interfaces:**
- Consumes: `listBookmarkedRoutes` (Task 3); existing `savedRouteSummary`, `bucketColor`, `Link`.

- [ ] **Step 1: Add the bookmarks query**

In `src/app/saved-routes.tsx`, add the import:

```typescript
import { listBookmarkedRoutes, listSavedRoutes } from '@/lib/routes';
```

(remove the old single-name `listSavedRoutes` import line). Then, after the existing `routes` query, add:

```typescript
  const { data: bookmarked } = useQuery({
    queryKey: ['bookmarked-routes', userId],
    queryFn: () => listBookmarkedRoutes(userId as string),
    enabled: !!userId,
  });
```

- [ ] **Step 2: Render the "Saved from others" section**

After the existing owned-routes `<View style={styles.list}>...</View>` block, add:

```tsx
      {bookmarked && bookmarked.length > 0 && (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>Saved from others</Text>
          <View style={styles.list}>
            {bookmarked.map((row) => {
              const s = savedRouteSummary(row);
              return (
                <Link key={row.id} href={`/route/${row.id}`} asChild>
                  <Pressable style={[styles.card, { borderColor: colors.border }]}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{s.title}</Text>
                    <View style={[styles.pill, { backgroundColor: bucketColor(s.bucket) }]}>
                      <Text style={styles.pillText}>{s.bucket}</Text>
                    </View>
                    <Text style={{ color: colors.textSecondary }}>{s.stat}</Text>
                  </Pressable>
                </Link>
              );
            })}
          </View>
        </>
      )}
```

If the existing owned-routes card markup uses different style names, reuse those exact names instead — match the file's existing card structure rather than introducing new styles. Add any missing style keys (`card`, `cardTitle`, `pill`, `pillText`) only if they are not already defined in this file.

- [ ] **Step 3: Verify compile + tests**

Run: `npm run typecheck && npx jest`
Expected: both PASS.

- [ ] **Step 4: Commit**

```bash
git add src/app/saved-routes.tsx
git commit -m "feat(routes): show bookmarked routes in Saved routes"
```

---

### Task 9: Full verification

- [ ] **Step 1: Typecheck**

Run: `npm run typecheck`
Expected: 0 errors.

- [ ] **Step 2: Full test suite**

Run: `npx jest`
Expected: all PASS (122 prior + new). Note the new total.

- [ ] **Step 3: Web SPA build**

Run: `npm run export:web`
Expected: build completes, no errors.

- [ ] **Step 4: Manual smoke (preview)**

Start the `hillwise-web` preview, log in, open a saved route. Confirm: action row shows Comment + Share (you own it); Comment opens the comments screen and a posted comment appears; Share copies a `/route/<id>` link. (Visitor Save path needs a second account viewing a shared route — optional.)

---

## Self-Review

- **Spec coverage:** is_public + public-read policy → T1. route_comments → T1+T4+T7. saved_route_bookmarks → T1+T2. setRouteShared → T3. listBookmarkedRoutes + Saved-from-others → T3+T8. route-actions (owner vs visitor) → T5. detail mount + nested folder → T6. comments screen → T7. All spec sections mapped.
- **Out-of-scope honored:** no unshare UI, no owner moderation, no likes/replies, bookmark-by-reference (not copy) — none added.
- **Type consistency:** `RouteComment` fields (`authorName`, `avatarUrl`, `createdAt`, `userId`) consistent across T4/T7. `RouteActions` prop names (`routeId`, `title`, `ownerId`) consistent across T5/T6. Query keys `route-bookmarked` / `route-comments` / `bookmarked-routes` distinct.
- **Placeholders:** none — every code step shows full code; the only conditional instruction (T8 style-name reuse) is explicit about matching existing markup.
