# Ride Activities — Phase 3 (Region Feed + Social) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an "Interesting in your region" feed of nearby riders' public activities and wire the activity card's like / comment / share / follow actions.

**Architecture:** Thin data-access libs for likes, comments, and the region feed (mirroring the route-social slice). `activity-meta` is extended with the viewer's `liked` and `following` state. A reusable `ActivityCardLoader` component fetches meta and supplies all the action handlers, used by the Activities screen (which gains a Mine | Region segment) and the detail screen. The activity detail route is restructured into a folder so it can host a comments sub-screen.

**Tech Stack:** React Native, Expo Router, TypeScript, `@tanstack/react-query`, Supabase, `@testing-library/react-native`.

## Global Constraints

- Node ≥ 22. `npm run typecheck` has 2 KNOWN pre-existing `.css` errors (nav-map.web.tsx, theme.ts) — "clean" = no errors beyond those.
- All data access imports `import { supabase } from '@/lib/supabase';`.
- Lib tests: build `jest.mock` factories with everything defined INSIDE the factory, exposed via `__mocks` (the pattern in `src/lib/__tests__/saved-route-bookmarks.test.ts`). Never reference an out-of-scope non-`mock`-prefixed variable from a factory.
- Component tests: mock `expo-router`/`expo-linking`; wrap in a `QueryClientProvider` if the component fetches (the `route-actions` test shows the pattern).
- Plain commits, no `Co-Authored-By`. Keep the full jest suite green; web export green.

## Reused infrastructure

- `CompletedRide`, `listMyActivities`, `getActivity` (`src/lib/activities.ts`).
- `ActivityMeta`, `loadActivityMeta` (`src/lib/activity-meta.ts`, Phase 2) — extended here.
- `ActivityCard` (`src/components/activity-card.tsx`, Phase 2) — already accepts `liked`, `showFollow`, and `onLike/onComment/onShare/onFollow`.
- `haversineMeters` (`src/lib/geo-distance.ts`); `getCurrentLocation` (`src/lib/location.ts`).
- `followUser`, `unfollowUser`, `getFollowStats` (`src/lib/follows.ts`) — `getFollowStats(id)` returns `{ followers, following, isFollowing }`.
- Tables `activity_likes`, `activity_comments` (migration 0014). RLS already allows like/comment on visible activities.
- Share/link pattern from `src/components/route-actions.tsx` (Linking.createURL + Web `navigator.share`/clipboard + native `Share`).
- Comments screen pattern from `src/app/route/[id]/comments.tsx`.
- `LngLat` (`@/lib/types`).

---

### Task 1: `activity-likes.ts` — like data access

**Files:**
- Create: `src/lib/activity-likes.ts`
- Test: `src/lib/__tests__/activity-likes.test.ts`

**Interfaces:**
- Produces: `isActivityLiked(userId, rideId): Promise<boolean>`, `likeActivity(userId, rideId): Promise<void>`, `unlikeActivity(userId, rideId): Promise<void>` against table `activity_likes`.

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activity-likes.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { ride_id: 'a1' }, error: null });
  const eq2 = jest.fn(() => ({ maybeSingle }));
  const eq1 = jest.fn(() => ({ eq: eq2 }));
  const select = jest.fn(() => ({ eq: eq1 }));
  const insert = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, insert, del } };
});

import { isActivityLiked, likeActivity, unlikeActivity } from '@/lib/activity-likes';

describe('activity-likes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('isActivityLiked true when a row exists', async () => {
    const { __mocks } = require('@/lib/supabase');
    const r = await isActivityLiked('u1', 'a1');
    expect(__mocks.from).toHaveBeenCalledWith('activity_likes');
    expect(r).toBe(true);
  });

  it('likeActivity inserts the pair', async () => {
    const { __mocks } = require('@/lib/supabase');
    await likeActivity('u1', 'a1');
    expect(__mocks.insert).toHaveBeenCalledWith({ user_id: 'u1', ride_id: 'a1' });
  });

  it('unlikeActivity deletes', async () => {
    const { __mocks } = require('@/lib/supabase');
    await unlikeActivity('u1', 'a1');
    expect(__mocks.del).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run → fails.** `npx jest src/lib/__tests__/activity-likes.test.ts` → module not found.

- [ ] **Step 3: Implement.** Create `src/lib/activity-likes.ts`:

```typescript
// Activity likes data access. Mirror of saved-route-bookmarks.ts.
import { supabase } from '@/lib/supabase';

export async function likeActivity(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase.from('activity_likes').insert({ user_id: userId, ride_id: rideId });
  if (error) throw error;
}

export async function unlikeActivity(userId: string, rideId: string): Promise<void> {
  const { error } = await supabase
    .from('activity_likes')
    .delete()
    .eq('user_id', userId)
    .eq('ride_id', rideId);
  if (error) throw error;
}

export async function isActivityLiked(userId: string, rideId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('activity_likes')
    .select('ride_id')
    .eq('user_id', userId)
    .eq('ride_id', rideId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
```

- [ ] **Step 4: Run → passes.** `npx jest src/lib/__tests__/activity-likes.test.ts` → 3 pass.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/activity-likes.ts src/lib/__tests__/activity-likes.test.ts
git commit -m "feat(activities): like data access"
```

---

### Task 2: `activity-comments.ts` — comment data access

**Files:**
- Create: `src/lib/activity-comments.ts`
- Test: `src/lib/__tests__/activity-comments.test.ts`

**Interfaces:**
- Produces:
  - `type ActivityComment = { id: string; body: string; createdAt: string; userId: string; authorName: string }`
  - `listActivityComments(rideId): Promise<ActivityComment[]>` (author name via a second `profiles` query — same approach as `src/lib/route-comments.ts`)
  - `addActivityComment(rideId, userId, body): Promise<void>`
  - `deleteActivityComment(id): Promise<void>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activity-comments.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  const order = jest.fn().mockResolvedValue({
    data: [{ id: 'c1', body: 'strong climb', created_at: 't0', user_id: 'u1' }],
    error: null,
  });
  const commentsEq = jest.fn(() => ({ order }));
  const inFn = jest.fn().mockResolvedValue({
    data: [{ id: 'u1', full_name: 'Ada', username: 'ada' }],
    error: null,
  });
  const insert = jest.fn().mockResolvedValue({ error: null });
  const delEq = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: delEq }));
  const select = jest.fn((cols: string) => (cols.includes('body') ? { eq: commentsEq } : { in: inFn }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, insert, del, delEq } };
});

import { addActivityComment, deleteActivityComment, listActivityComments } from '@/lib/activity-comments';

describe('activity-comments', () => {
  beforeEach(() => jest.clearAllMocks());

  it('listActivityComments merges author names', async () => {
    const rows = await listActivityComments('a1');
    expect(rows).toEqual([
      { id: 'c1', body: 'strong climb', createdAt: 't0', userId: 'u1', authorName: 'Ada' },
    ]);
  });

  it('addActivityComment inserts ride/user/body', async () => {
    const { __mocks } = require('@/lib/supabase');
    await addActivityComment('a1', 'u1', 'nice');
    expect(__mocks.from).toHaveBeenCalledWith('activity_comments');
    expect(__mocks.insert).toHaveBeenCalledWith({ ride_id: 'a1', user_id: 'u1', body: 'nice' });
  });

  it('deleteActivityComment deletes by id', async () => {
    const { __mocks } = require('@/lib/supabase');
    await deleteActivityComment('c1');
    expect(__mocks.delEq).toHaveBeenCalledWith('id', 'c1');
  });
});
```

- [ ] **Step 2: Run → fails.** `npx jest src/lib/__tests__/activity-comments.test.ts` → module not found.

- [ ] **Step 3: Implement.** Create `src/lib/activity-comments.ts`:

```typescript
// Flat per-activity comments. Author names fetched in a second profiles query
// (same approach as src/lib/route-comments.ts).
import { supabase } from '@/lib/supabase';

export type ActivityComment = {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  authorName: string;
};

export async function listActivityComments(rideId: string): Promise<ActivityComment[]> {
  const { data: rows, error } = await supabase
    .from('activity_comments')
    .select('id, body, created_at, user_id')
    .eq('ride_id', rideId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const comments = rows ?? [];

  const ids = [...new Set(comments.map((c) => c.user_id))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, username')
      .in('id', ids);
    if (pErr) throw pErr;
    for (const p of profiles ?? []) names.set(p.id, p.full_name ?? p.username ?? 'Rider');
  }

  return comments.map((c) => ({
    id: c.id,
    body: c.body,
    createdAt: c.created_at,
    userId: c.user_id,
    authorName: names.get(c.user_id) ?? 'Rider',
  }));
}

export async function addActivityComment(rideId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('activity_comments')
    .insert({ ride_id: rideId, user_id: userId, body });
  if (error) throw error;
}

export async function deleteActivityComment(id: string): Promise<void> {
  const { error } = await supabase.from('activity_comments').delete().eq('id', id);
  if (error) throw error;
}
```

- [ ] **Step 4: Run → passes.** 3 pass.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/activity-comments.ts src/lib/__tests__/activity-comments.test.ts
git commit -m "feat(activities): comment data access"
```

---

### Task 3: `activity-feed.ts` — region feed

**Files:**
- Create: `src/lib/activity-feed.ts`
- Test: `src/lib/__tests__/activity-feed.test.ts`

**Interfaces:**
- Consumes: `supabase`; `CompletedRide`; `haversineMeters`; `LngLat`.
- Produces: `listRegionActivities(viewerId: string, origin: LngLat | null): Promise<CompletedRide[]>` — public activities NOT authored by `viewerId`, ordered nearest-start-first when `origin` is given, else newest-first (the query already returns newest-first).

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activity-feed.test.ts`:

```typescript
jest.mock('@/lib/supabase', () => {
  const limit = jest.fn().mockResolvedValue({
    data: [
      { id: 'far', user_id: 'other', is_public: true, geometry: { coordinates: [{ lng: 10, lat: 10 }] } },
      { id: 'near', user_id: 'other', is_public: true, geometry: { coordinates: [{ lng: 0.1, lat: 0.1 }] } },
    ],
    error: null,
  });
  const order = jest.fn(() => ({ limit }));
  const neq = jest.fn(() => ({ order }));
  const eq = jest.fn(() => ({ neq }));
  const select = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ select }));
  return { supabase: { from }, __mocks: { from, eq, neq } };
});

import { listRegionActivities } from '@/lib/activity-feed';

describe('listRegionActivities', () => {
  it('excludes the viewer and orders nearest-start-first when origin is given', async () => {
    const { __mocks } = require('@/lib/supabase');
    const rows = await listRegionActivities('me', { lng: 0, lat: 0 });
    expect(__mocks.from).toHaveBeenCalledWith('completed_rides');
    expect(__mocks.eq).toHaveBeenCalledWith('is_public', true);
    expect(__mocks.neq).toHaveBeenCalledWith('user_id', 'me');
    expect(rows.map((r) => r.id)).toEqual(['near', 'far']);
  });

  it('keeps query order when origin is null', async () => {
    const rows = await listRegionActivities('me', null);
    expect(rows.map((r) => r.id)).toEqual(['far', 'near']);
  });
});
```

- [ ] **Step 2: Run → fails.** module not found.

- [ ] **Step 3: Implement.** Create `src/lib/activity-feed.ts`:

```typescript
// Region feed: public activities from other riders, nearest-start-first.
import type { CompletedRide } from '@/lib/activities';
import { haversineMeters } from '@/lib/geo-distance';
import { supabase } from '@/lib/supabase';
import type { LngLat } from '@/lib/types';

function startPoint(ride: CompletedRide): LngLat | null {
  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  return coords[0] ?? null;
}

export async function listRegionActivities(viewerId: string, origin: LngLat | null): Promise<CompletedRide[]> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('is_public', true)
    .neq('user_id', viewerId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const rides = (data ?? []) as CompletedRide[];
  if (!origin) return rides;
  return [...rides].sort((a, b) => {
    const da = startPoint(a) ? haversineMeters(origin, startPoint(a)!) : Infinity;
    const db = startPoint(b) ? haversineMeters(origin, startPoint(b)!) : Infinity;
    return da - db;
  });
}
```

- [ ] **Step 4: Run → passes.** 2 pass.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/activity-feed.ts src/lib/__tests__/activity-feed.test.ts
git commit -m "feat(activities): region activity feed (nearest-first)"
```

---

### Task 4: Extend `activity-meta` with `liked` + `following`

**Files:**
- Modify: `src/lib/activity-meta.ts`
- Modify: `src/lib/__tests__/activity-meta.test.ts`

**Interfaces:**
- Consumes: `isActivityLiked` (Task 1); `getFollowStats` (`@/lib/follows`).
- Produces: `ActivityMeta` gains `liked: boolean` and `following: boolean`. `loadActivityMeta` resolves `liked` via `isActivityLiked(viewerId, ride.id)`, and `following` via `getFollowStats(ride.user_id).isFollowing` (only when not own; `false` for own).

- [ ] **Step 1: Update the test**

In `src/lib/__tests__/activity-meta.test.ts`, add mocks for the two new deps (place near the other `jest.mock` calls):

```typescript
jest.mock('@/lib/activity-likes', () => ({ isActivityLiked: jest.fn().mockResolvedValue(true) }));
jest.mock('@/lib/follows', () => ({ getFollowStats: jest.fn().mockResolvedValue({ followers: 2, following: 1, isFollowing: true }) }));
```

And extend the existing assertions in the `it(...)` body:

```typescript
    expect(meta.liked).toBe(true);
    expect(meta.following).toBe(false); // own activity → following is false
```

- [ ] **Step 2: Run → fails.** `npx jest src/lib/__tests__/activity-meta.test.ts` → `liked`/`following` undefined.

- [ ] **Step 3: Implement.** In `src/lib/activity-meta.ts`:

Add imports:

```typescript
import { isActivityLiked } from '@/lib/activity-likes';
import { getFollowStats } from '@/lib/follows';
```

Add to the `ActivityMeta` type:

```typescript
  liked: boolean;
  following: boolean;
```

In `loadActivityMeta`, replace the final `return { ... }` with logic that also resolves liked/following:

```typescript
  const isOwn = ride.user_id === viewerId;
  const liked = await isActivityLiked(viewerId, ride.id);
  const following = isOwn ? false : (await getFollowStats(ride.user_id)).isFollowing;

  return {
    authorName,
    avatarUrl: profile?.avatarUrl ?? null,
    locationLabel,
    likeCount,
    commentCount,
    isOwn,
    liked,
    following,
  };
```

(Remove the old inline `isOwn: ride.user_id === viewerId` from the returned object — it is now the `isOwn` const.)

- [ ] **Step 4: Run → passes.** `npx jest src/lib/__tests__/activity-meta.test.ts` → pass.

- [ ] **Step 5: Commit.**

```bash
git add src/lib/activity-meta.ts src/lib/__tests__/activity-meta.test.ts
git commit -m "feat(activities): activity-meta resolves liked + following"
```

---

### Task 5: Restructure detail to a folder + comments screen

**Files:**
- Move: `src/app/activity/[id].tsx` → `src/app/activity/[id]/index.tsx`
- Create: `src/app/activity/[id]/comments.tsx`
- Modify: `src/app/_layout.tsx`

**Interfaces:**
- Consumes: `listActivityComments`, `addActivityComment` (Task 2); `useAuth`, `Screen`, `Button`.

- [ ] **Step 1: Move the detail file (preserve history)**

```bash
mkdir -p src/app/activity/'[id]'
git mv src/app/activity/'[id]'.tsx src/app/activity/'[id]'/index.tsx
```

- [ ] **Step 2: Create the comments screen**

Create `src/app/activity/[id]/comments.tsx`:

```tsx
// Flat comment list + compose box for an activity.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addActivityComment, listActivityComments } from '@/lib/activity-comments';
import { useAuth } from '@/lib/auth';

export default function ActivityComments() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const { data: comments } = useQuery({
    queryKey: ['activity-comments', id],
    queryFn: () => listActivityComments(id),
    enabled: !!id,
  });

  const post = useMutation({
    mutationFn: () => addActivityComment(id, userId as string, body.trim()),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['activity-comments', id] });
    },
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Comments</Text>
      <FlatList
        data={comments ?? []}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={<Text style={{ color: colors.textSecondary }}>No comments yet.</Text>}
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

- [ ] **Step 3: Fix the route registration**

In `src/app/_layout.tsx`, replace the line `<Stack.Screen name="activity/[id]" options={{ headerShown: true, title: 'Activity' }} />` with:

```tsx
        <Stack.Screen name="activity/[id]/index" options={{ headerShown: true, title: 'Activity' }} />
        <Stack.Screen name="activity/[id]/comments" options={{ headerShown: true, title: 'Comments' }} />
```

- [ ] **Step 4: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 5: Commit**

```bash
git add src/app/activity src/app/_layout.tsx
git commit -m "feat(activities): activity comments screen (nested route folder)"
```

---

### Task 6: `ActivityCardLoader` — wire like/comment/share/follow; add Region feed

**Files:**
- Create: `src/components/activity-card-loader.tsx`
- Modify: `src/app/completed-activities.tsx`
- Modify: `src/app/activity/[id]/index.tsx`

**Interfaces:**
- Consumes: `ActivityCard`; `loadActivityMeta`; `likeActivity`/`unlikeActivity` (Task 1); `followUser` (`@/lib/follows`); `CompletedRide`; `listMyActivities`; `listRegionActivities` (Task 3); `getCurrentLocation`.
- Produces: `ActivityCardLoader({ ride, viewerId, showFollow }: { ride: CompletedRide; viewerId: string; showFollow?: boolean })` — loads meta, renders `ActivityCard` with all handlers wired.

- [ ] **Step 1: Create the loader**

Create `src/components/activity-card-loader.tsx`:

```tsx
// Loads activity meta and wires the card's like / comment / share / follow actions.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Platform, Share } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import type { CompletedRide } from '@/lib/activities';
import { isActivityLiked, likeActivity, unlikeActivity } from '@/lib/activity-likes';
import { loadActivityMeta } from '@/lib/activity-meta';
import { followUser } from '@/lib/follows';

async function shareActivity(rideId: string, title: string) {
  const url = Linking.createURL(`/activity/${rideId}`);
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav?.share) await nav.share({ title, url }).catch(() => {});
    else if (nav?.clipboard) await nav.clipboard.writeText(url);
    return;
  }
  await Share.share({ message: `${title} — ${url}`, url });
}

export function ActivityCardLoader({
  ride, viewerId, showFollow,
}: { ride: CompletedRide; viewerId: string; showFollow?: boolean }) {
  const queryClient = useQueryClient();

  const { data: meta } = useQuery({
    queryKey: ['activity-meta', ride.id, viewerId],
    queryFn: () => loadActivityMeta(ride, viewerId),
  });

  const likeMutation = useMutation({
    mutationFn: async () => {
      const liked = await isActivityLiked(viewerId, ride.id);
      return liked ? unlikeActivity(viewerId, ride.id) : likeActivity(viewerId, ride.id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['activity-meta', ride.id, viewerId] }),
  });

  const followMutation = useMutation({
    mutationFn: () => followUser(viewerId, ride.user_id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['activity-meta', ride.id, viewerId] }),
  });

  if (!meta) return null;

  return (
    <ActivityCard
      ride={ride}
      meta={meta}
      liked={meta.liked}
      showFollow={showFollow && !meta.following}
      onPress={() => router.push(`/activity/${ride.id}`)}
      onLike={() => likeMutation.mutate()}
      onComment={() => router.push(`/activity/${ride.id}/comments`)}
      onShare={() => void shareActivity(ride.id, ride.title)}
      onFollow={() => followMutation.mutate()}
    />
  );
}
```

- [ ] **Step 2: Use the loader + add Region segment in `completed-activities.tsx`**

Rewrite `src/app/completed-activities.tsx`:

```tsx
// Completed activities: your own rides (Mine) and nearby public rides (Region).
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listMyActivities } from '@/lib/activities';
import { listRegionActivities } from '@/lib/activity-feed';
import { useAuth } from '@/lib/auth';
import { getCurrentLocation } from '@/lib/location';

type Segment = 'mine' | 'region';

export default function CompletedActivities() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [segment, setSegment] = useState<Segment>('mine');

  const { data: origin } = useQuery({ queryKey: ['my-location'], queryFn: getCurrentLocation, staleTime: Infinity });

  const mine = useQuery({
    queryKey: ['my-activities', userId],
    queryFn: () => listMyActivities(userId as string),
    enabled: !!userId && segment === 'mine',
  });
  const region = useQuery({
    queryKey: ['region-activities', userId, origin],
    queryFn: () => listRegionActivities(userId as string, origin ?? null),
    enabled: !!userId && segment === 'region',
  });

  const rides = segment === 'mine' ? mine.data : region.data;
  const isLoading = segment === 'mine' ? mine.isLoading : region.isLoading;

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Activities</Text>

      <View style={[styles.segments, { borderColor: colors.border }]}>
        {(['mine', 'region'] as Segment[]).map((s) => (
          <Pressable
            key={s}
            onPress={() => setSegment(s)}
            style={[styles.segment, segment === s && { backgroundColor: colors.accent }]}>
            <Text style={{ color: segment === s ? '#fff' : colors.textSecondary, fontWeight: '700' }}>
              {s === 'mine' ? 'Mine' : 'Interesting in your region'}
            </Text>
          </Pressable>
        ))}
      </View>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!rides || rides.length === 0) && (
        <View style={styles.empty}>
          <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {segment === 'mine' ? 'No activities yet' : 'Nothing nearby yet'}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {segment === 'mine'
              ? 'Finish a ride in follow mode and it will show up here.'
              : 'Public rides from riders near you will appear here.'}
          </Text>
        </View>
      )}

      <View style={styles.list}>
        {userId &&
          rides?.map((r) => (
            <ActivityCardLoader key={r.id} ride={r} viewerId={userId} showFollow={segment === 'region'} />
          ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  segments: { flexDirection: 'row', borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginTop: Spacing.two },
  segment: { flex: 1, paddingVertical: Spacing.two, alignItems: 'center' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.three, marginTop: Spacing.three },
});
```

- [ ] **Step 3: Use the loader on the detail screen**

In `src/app/activity/[id]/index.tsx`, replace the inline `loadActivityMeta` query + `<ActivityCard ... />` with the loader. Replace the file body's imports/usage so it reads:

```tsx
// Activity detail: the full card (with wired actions) plus every photo.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { useAuth } from '@/lib/auth';

export default function ActivityDetail() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? '';

  const { data: ride, isLoading } = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivity(id),
    enabled: !!id,
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <ActivityCardLoader ride={ride} viewerId={viewerId} showFollow={ride.user_id !== viewerId} />
        {ride.photos.slice(1).map((u) => (
          <Image key={u} source={{ uri: u }} style={styles.photo} />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  photo: { width: '100%', height: 240, borderRadius: 12 },
});
```

- [ ] **Step 4: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 5: Commit**

```bash
git add src/components/activity-card-loader.tsx src/app/completed-activities.tsx src/app/activity/'[id]'/index.tsx
git commit -m "feat(activities): wire like/comment/share/follow + region feed segment"
```

---

### Task 7: Phase 3 verification

- [ ] **Step 1:** `npm run typecheck` → 0 errors beyond the 2 known `.css`.
- [ ] **Step 2:** `npx jest` → all pass (Phase 3 adds 3 lib test files + the extended meta test).
- [ ] **Step 3:** `npm run export:web` → builds.
- [ ] **Step 4: Manual smoke (preview, logged in):** Activities → tap the heart on a card (count goes 0→1, fills); tap the comment icon → comments screen → post a comment → it appears, count increments; tap Share → link copied; switch to the "Interesting in your region" segment → see other riders' public activities (seed a second public activity under a different user if needed) with a Follow button that disappears after tapping.

---

## Self-Review

- **Spec coverage (Phase 3):** region feed nearest-first excluding self → T3. like toggle + count → T1 + T4 + T6. comment list/compose → T2 + T5 + T6. share link → T6. follow → T4 (state) + T6 (action). visibility toggle is NOT built (spec listed it optional; activities default public) — noted as deliberate cut.
- **Type consistency:** `ActivityMeta` gains `liked`/`following` (T4), consumed by `ActivityCard` (existing `liked` prop) and `ActivityCardLoader` (T6). `listRegionActivities(viewerId, origin)` signature identical T3↔T6. `ActivityComment` (T2) consumed by the comments screen (T5). Query key `['activity-meta', ride.id, viewerId]` is used consistently in T6 (note: this differs from Phase 2's `['activity-meta', ride.id]` — T6's loader supersedes the Phase-2 inline loaders, which it replaces in both screens, so no stale-key collision remains).
- **Placeholders:** none — every code step is complete.
- **Auth-guard regression guard:** T5 registers `activity/[id]/index` and `activity/[id]/comments` under `Stack.Protected` (the same trap the route + Phase-1 restructures hit).
- **Deliberate cut:** no per-activity visibility toggle UI (activities are public by default); no comment delete UI on activities (lib `deleteActivityComment` exists, wired later if wanted).
