# Ride Activities — Phase 2 (Activity Card + Detail) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render saved rides as Komoot-style activity cards (avatar + name, title, stats grid, photo collage with route-map thumbnail, like/comment/share footer) in the Activities list, plus a full activity detail screen.

**Architecture:** A pure, data-only `activity-card` component (no fetching inside). A small `activity-meta` loader resolves the author profile, a lazy reverse-geocoded location label, and like/comment counts for a ride. The Activities list and detail screen compose loader + card. A pure `time-ago` helper formats timestamps.

**Tech Stack:** React Native, Expo Router, TypeScript, `@tanstack/react-query`, Supabase, `@testing-library/react-native`.

## Global Constraints

- Node ≥ 22. `npm run typecheck` has 2 KNOWN pre-existing `.css` errors (nav-map.web.tsx, theme.ts) — "clean" = no errors beyond those.
- All data access imports `import { supabase } from '@/lib/supabase';`.
- Lib tests mock `@/lib/supabase` per `src/lib/__tests__/routes.test.ts`. Component tests follow `src/components/__tests__/route-actions.test.tsx` (mock `expo-router`/`expo-linking`, wrap in a `QueryClientProvider` only if the component fetches — the card does NOT fetch, so no provider needed).
- Jest hoisting: a `jest.mock` factory may only reference variables defined INSIDE the factory or names prefixed with `mock`. Build mocks the way `src/lib/__tests__/saved-route-bookmarks.test.ts` does (everything inside the factory, exposed via `__mocks`).
- Plain commits, no `Co-Authored-By`. Keep the full jest suite green.

## Reused infrastructure

- `CompletedRide` type + `listMyActivities`/`getActivity` (`src/lib/activities.ts`, Phase 1).
- `getMyProfile(userId): Promise<MyProfile|null>` — `MyProfile = { id, username, fullName, avatarUrl, ... }` (`src/lib/profile.ts`). Works for any user id.
- `reverseGeocode(point: LngLat): Promise<{ label, lng, lat } | null>` (`src/lib/mapbox.ts`).
- `Avatar({ url?, name?, size? })` (`src/components/ui/avatar.tsx`).
- `RouteMap({ coordinates, profile, height? })` (`src/components/route-map.tsx`) — used as the map thumbnail (see `ride-card.tsx` `height={150}`).
- `metersToMiles`, `metersToFeet` (`src/lib/units.ts`).
- Tables `activity_likes`, `activity_comments` (Phase 1 migration 0014) — read counts only in Phase 2.

---

### Task 1: `time-ago.ts` — relative time

**Files:**
- Create: `src/lib/time-ago.ts`
- Test: `src/lib/__tests__/time-ago.test.ts`

**Interfaces:**
- Produces: `timeAgo(iso: string, now?: number): string` — "just now", "5 min ago", "3 h ago", "7 days ago", "3 weeks ago".

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/time-ago.test.ts`:

```typescript
import { timeAgo } from '@/lib/time-ago';

const NOW = Date.parse('2026-06-28T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('timeAgo', () => {
  it('formats common ranges', () => {
    expect(timeAgo(ago(10_000), NOW)).toBe('just now');
    expect(timeAgo(ago(5 * 60_000), NOW)).toBe('5 min ago');
    expect(timeAgo(ago(3 * 3_600_000), NOW)).toBe('3 h ago');
    expect(timeAgo(ago(7 * 86_400_000), NOW)).toBe('7 days ago');
    expect(timeAgo(ago(21 * 86_400_000), NOW)).toBe('3 weeks ago');
  });
});
```

- [ ] **Step 2: Run → fails**

Run: `npx jest src/lib/__tests__/time-ago.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/time-ago.ts`:

```typescript
// Compact relative-time formatting for activity cards.
export function timeAgo(iso: string, now: number = Date.now()): string {
  const diff = Math.max(0, now - Date.parse(iso));
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const days = Math.floor(hr / 24);
  if (days < 14) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 8) return `${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}
```

- [ ] **Step 4: Run → passes**

Run: `npx jest src/lib/__tests__/time-ago.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/time-ago.ts src/lib/__tests__/time-ago.test.ts
git commit -m "feat(activities): timeAgo relative-time helper"
```

---

### Task 2: `activity-meta.ts` — author, location, counts

**Files:**
- Create: `src/lib/activity-meta.ts`
- Test: `src/lib/__tests__/activity-meta.test.ts`

**Interfaces:**
- Consumes: `getMyProfile` (`@/lib/profile`); `reverseGeocode` (`@/lib/mapbox`); `supabase`; `CompletedRide` (`@/lib/activities`); `LngLat` (`@/lib/types`).
- Produces:
  - `type ActivityMeta = { authorName: string; avatarUrl: string | null; locationLabel: string | null; likeCount: number; commentCount: number; isOwn: boolean }`
  - `loadActivityMeta(ride: CompletedRide, viewerId: string): Promise<ActivityMeta>`

- [ ] **Step 1: Write the failing test**

Create `src/lib/__tests__/activity-meta.test.ts`:

```typescript
jest.mock('@/lib/profile', () => ({
  getMyProfile: jest.fn().mockResolvedValue({ fullName: 'Jay Sul', username: 'jay', avatarUrl: 'a.jpg' }),
}));
jest.mock('@/lib/mapbox', () => ({
  reverseGeocode: jest.fn().mockResolvedValue({ label: 'California, United States', lng: 0, lat: 0 }),
}));
jest.mock('@/lib/supabase', () => {
  const eq = jest.fn().mockResolvedValue({ count: 3, error: null });
  const select = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ select }));
  return { supabase: { from } };
});

import { loadActivityMeta } from '@/lib/activity-meta';

const ride = {
  id: 'act1', user_id: 'u1',
  geometry: { coordinates: [{ lng: -122.4, lat: 37.7 }, { lng: -122.5, lat: 37.8 }] },
} as never;

describe('loadActivityMeta', () => {
  it('resolves author name, location label, counts, and ownership', async () => {
    const meta = await loadActivityMeta(ride, 'u1');
    expect(meta.authorName).toBe('Jay Sul');
    expect(meta.avatarUrl).toBe('a.jpg');
    expect(meta.locationLabel).toBe('California, United States');
    expect(meta.likeCount).toBe(3);
    expect(meta.commentCount).toBe(3);
    expect(meta.isOwn).toBe(true);
  });
});
```

- [ ] **Step 2: Run → fails**

Run: `npx jest src/lib/__tests__/activity-meta.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/activity-meta.ts`:

```typescript
// Resolves the display metadata for an activity card: author, a lazily
// reverse-geocoded location label, and like/comment counts.
import type { CompletedRide } from '@/lib/activities';
import { reverseGeocode } from '@/lib/mapbox';
import { getMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import type { LngLat } from '@/lib/types';

export type ActivityMeta = {
  authorName: string;
  avatarUrl: string | null;
  locationLabel: string | null;
  likeCount: number;
  commentCount: number;
  isOwn: boolean;
};

async function countFor(table: 'activity_likes' | 'activity_comments', rideId: string): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq('ride_id', rideId);
  if (error) throw error;
  return count ?? 0;
}

export async function loadActivityMeta(ride: CompletedRide, viewerId: string): Promise<ActivityMeta> {
  const profile = await getMyProfile(ride.user_id);
  const authorName = profile?.fullName ?? profile?.username ?? 'Rider';

  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  let locationLabel: string | null = null;
  if (coords.length > 0) {
    try {
      const place = await reverseGeocode(coords[0]);
      locationLabel = place?.label ?? null;
    } catch {
      locationLabel = null;
    }
  }

  const [likeCount, commentCount] = await Promise.all([
    countFor('activity_likes', ride.id),
    countFor('activity_comments', ride.id),
  ]);

  return {
    authorName,
    avatarUrl: profile?.avatarUrl ?? null,
    locationLabel,
    likeCount,
    commentCount,
    isOwn: ride.user_id === viewerId,
  };
}
```

- [ ] **Step 4: Run → passes**

Run: `npx jest src/lib/__tests__/activity-meta.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/activity-meta.ts src/lib/__tests__/activity-meta.test.ts
git commit -m "feat(activities): activity-meta loader (author, location, counts)"
```

---

### Task 3: `activity-card.tsx` — the Komoot-style card

**Files:**
- Create: `src/components/activity-card.tsx`
- Test: `src/components/__tests__/activity-card.test.tsx`

**Interfaces:**
- Consumes: `CompletedRide` (`@/lib/activities`); `ActivityMeta` (`@/lib/activity-meta`); `timeAgo` (`@/lib/time-ago`); `Avatar` (`@/components/ui/avatar`); `RouteMap` (`@/components/route-map`); `units`; `LngLat`.
- Produces: `ActivityCard({ ride, meta, showFollow, onPress, onLike, onComment, onShare, onFollow }: ActivityCardProps)` where
  `ActivityCardProps = { ride: CompletedRide; meta: ActivityMeta; showFollow?: boolean; onPress?: () => void; onLike?: () => void; onComment?: () => void; onShare?: () => void; onFollow?: () => void }`.
  Data-only — does NOT fetch.

- [ ] **Step 1: Write the failing test**

Create `src/components/__tests__/activity-card.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react-native';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ text: '#fff', textSecondary: '#888', border: '#333', accent: '#e8772e', background: '#111', backgroundElement: '#222' }),
}));
jest.mock('@/components/route-map', () => ({ RouteMap: () => null }));

import { ActivityCard } from '@/components/activity-card';

const ride = {
  id: 'act1', user_id: 'u1', title: 'Pig Farm challenge', vehicle: 'bike',
  duration_s: 17760, distance_m: 71_450, ascent_m: 845, descent_m: 845, avg_speed_mps: 5.4,
  geometry: { coordinates: [{ lng: 0, lat: 0 }, { lng: 0.1, lat: 0.1 }] }, photos: [],
  is_public: true, started_at: '', ended_at: '', created_at: '2026-06-21T12:00:00Z',
} as never;

const meta = {
  authorName: 'Jay Sul', avatarUrl: null, locationLabel: 'California, United States',
  likeCount: 1, commentCount: 0, isOwn: false,
};

describe('<ActivityCard />', () => {
  it('renders author, title, location, and like/comment counts', () => {
    render(<ActivityCard ride={ride} meta={meta} />);
    expect(screen.getByText(/Jay Sul/)).toBeTruthy();
    expect(screen.getByText('Pig Farm challenge')).toBeTruthy();
    expect(screen.getByText(/California, United States/)).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy(); // like count
  });

  it('shows Follow only when showFollow is set', () => {
    const { rerender } = render(<ActivityCard ride={ride} meta={meta} />);
    expect(screen.queryByLabelText('Follow')).toBeNull();
    rerender(<ActivityCard ride={ride} meta={meta} showFollow onFollow={() => {}} />);
    expect(screen.getByLabelText('Follow')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run → fails**

Run: `npx jest src/components/__tests__/activity-card.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/components/activity-card.tsx`:

```tsx
// Komoot-style activity card. Data-only: all values come from props.
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { RouteMap } from '@/components/route-map';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CompletedRide } from '@/lib/activities';
import type { ActivityMeta } from '@/lib/activity-meta';
import { timeAgo } from '@/lib/time-ago';
import type { LngLat } from '@/lib/types';
import { metersToFeet, metersToMiles } from '@/lib/units';

export type ActivityCardProps = {
  ride: CompletedRide;
  meta: ActivityMeta;
  showFollow?: boolean;
  onPress?: () => void;
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void;
  onFollow?: () => void;
  liked?: boolean;
};

export function ActivityCard({
  ride, meta, showFollow, onPress, onLike, onComment, onShare, onFollow, liked,
}: ActivityCardProps) {
  const colors = useTheme();
  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  const mph = (meta && (ride.avg_speed_mps * 2.23694)) || 0;

  const stat = (label: string, value: string) => (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
    </View>
  );

  return (
    <Pressable onPress={onPress} style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.header}>
        <Avatar url={meta.avatarUrl ?? undefined} name={meta.authorName} size={40} />
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: colors.text }]}>
            {meta.authorName} <Text style={{ color: colors.textSecondary }}>went cycling</Text>
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            {timeAgo(ride.created_at)}{meta.locationLabel ? ` · ${meta.locationLabel}` : ''}
          </Text>
        </View>
        <Ionicons name="globe-outline" size={18} color={colors.textSecondary} />
        {showFollow && !meta.isOwn && (
          <Pressable accessibilityRole="button" accessibilityLabel="Follow" onPress={onFollow} style={[styles.follow, { backgroundColor: colors.accent }]}>
            <Text style={styles.followText}>Follow</Text>
          </Pressable>
        )}
      </View>

      {/* Title */}
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>

      {/* Stat grid */}
      <View style={styles.stats}>
        {stat('Time', `${Math.floor(ride.duration_s / 3600)}h ${Math.round((ride.duration_s % 3600) / 60)}m`)}
        {stat('Distance', `${metersToMiles(ride.distance_m).toFixed(1)} mi`)}
        {stat('Speed', `${mph.toFixed(1)} mph`)}
        {stat('Ascent', `${Math.round(metersToFeet(ride.ascent_m))} ft`)}
        {stat('Descent', `${Math.round(metersToFeet(ride.descent_m))} ft`)}
      </View>

      {/* Media: first photo (or map) large, route-map thumbnail tile */}
      <View style={styles.media}>
        {ride.photos[0] ? (
          <Image source={{ uri: ride.photos[0] }} style={styles.photoLarge} />
        ) : (
          coords.length > 1 && <RouteMap coordinates={coords} profile={[]} height={180} />
        )}
        {ride.photos[0] && coords.length > 1 && (
          <View style={styles.thumb}>
            <RouteMap coordinates={coords} profile={[]} height={90} />
          </View>
        )}
      </View>

      {/* Footer */}
      <View style={[styles.footer, { borderColor: colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Like" onPress={onLike} style={styles.action}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.accent : colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.likeCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Comment" onPress={onComment} style={styles.action}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.commentCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={onShare} style={styles.action}>
          <Ionicons name="share-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>Share</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headerText: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  follow: { paddingHorizontal: Spacing.two, paddingVertical: 6, borderRadius: 999 },
  followText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { gap: 2 },
  statLabel: { fontSize: 11 },
  statValue: { fontSize: 15, fontWeight: '700' },
  media: { gap: Spacing.two },
  photoLarge: { width: '100%', height: 200, borderRadius: 12 },
  thumb: { position: 'absolute', right: 8, bottom: 8, width: 110, height: 90, borderRadius: 10, overflow: 'hidden' },
  footer: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { fontSize: 13, fontWeight: '600' },
});
```

- [ ] **Step 4: Run → passes**

Run: `npx jest src/components/__tests__/activity-card.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/activity-card.tsx src/components/__tests__/activity-card.test.tsx
git commit -m "feat(activities): Komoot-style activity card component"
```

---

### Task 4: Activities list renders cards

**Files:**
- Modify: `src/app/completed-activities.tsx`

**Interfaces:**
- Consumes: `listMyActivities` (existing); `loadActivityMeta` (Task 2); `ActivityCard` (Task 3); `useAuth`; `router`.

- [ ] **Step 1: Replace the row list with card loaders**

Rewrite `src/app/completed-activities.tsx`:

```tsx
// Completed activities — the rider's finished rides, as activity cards.
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CompletedRide, listMyActivities } from '@/lib/activities';
import { loadActivityMeta } from '@/lib/activity-meta';
import { useAuth } from '@/lib/auth';

function ActivityCardLoader({ ride, viewerId }: { ride: CompletedRide; viewerId: string }) {
  const { data: meta } = useQuery({
    queryKey: ['activity-meta', ride.id],
    queryFn: () => loadActivityMeta(ride, viewerId),
  });
  if (!meta) return null;
  return <ActivityCard ride={ride} meta={meta} onPress={() => router.push(`/activity/${ride.id}`)} />;
}

export default function CompletedActivities() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: rides, isLoading } = useQuery({
    queryKey: ['my-activities', userId],
    queryFn: () => listMyActivities(userId as string),
    enabled: !!userId,
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Completed activities</Text>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!rides || rides.length === 0) && (
        <View style={styles.empty}>
          <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
          <Text style={[styles.title, { color: colors.text }]}>No activities yet</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Finish a ride in follow mode and it will show up here.
          </Text>
        </View>
      )}

      <View style={styles.list}>
        {userId && rides?.map((r) => <ActivityCardLoader key={r.id} ride={r} viewerId={userId} />)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  title: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.three, marginTop: Spacing.three },
});
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 3: Commit**

```bash
git add src/app/completed-activities.tsx
git commit -m "feat(activities): Activities list renders activity cards"
```

---

### Task 5: Full activity detail screen

**Files:**
- Modify: `src/app/activity/[id].tsx`

**Interfaces:**
- Consumes: `getActivity` (existing); `loadActivityMeta` (Task 2); `ActivityCard` (Task 3); `useAuth`.

- [ ] **Step 1: Rewrite the detail to show the card + all photos**

Rewrite `src/app/activity/[id].tsx`:

```tsx
// Activity detail: the full card plus every photo. Comments land in Phase 3.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';

import { ActivityCard } from '@/components/activity-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActivity } from '@/lib/activities';
import { loadActivityMeta } from '@/lib/activity-meta';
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
  const { data: meta } = useQuery({
    queryKey: ['activity-meta', id],
    queryFn: () => loadActivityMeta(ride!, viewerId),
    enabled: !!ride,
  });

  if (isLoading) return <Screen><Text style={{ color: colors.textSecondary }}>Loading…</Text></Screen>;
  if (!ride) return <Screen><Text style={{ color: colors.textSecondary }}>Activity not found.</Text></Screen>;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        {meta && <ActivityCard ride={ride} meta={meta} />}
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

- [ ] **Step 2: Verify**

Run: `npm run typecheck` → clean.
Run: `npx jest` → full suite green.

- [ ] **Step 3: Commit**

```bash
git add src/app/activity/'[id]'.tsx
git commit -m "feat(activities): full activity detail with card + photos"
```

---

### Task 6: Phase 2 verification (+ seed one activity for preview)

- [ ] **Step 1:** `npm run typecheck` → 0 errors beyond the 2 known `.css`.
- [ ] **Step 2:** `npx jest` → all pass (Phase 2 adds 3 test files: time-ago, activity-meta, activity-card).
- [ ] **Step 3:** `npm run export:web` → builds.
- [ ] **Step 4: Seed one activity so the card is visible in preview.** Find the rider's user id, then insert a public completed ride with a real SF track. Run (requires `$SUPABASE_ACCESS_TOKEN`):

```bash
RIDER=$(curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data '{"query":"select id from auth.users where email='"'"'rider@hillwise.test'"'"' limit 1;"}' | jq -r '.[0].id')

curl -sS -X POST "https://api.supabase.com/v1/projects/rsjchyjyhxbpssfzobzf/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data "$(jq -Rs '{query: .}' <<SQL
insert into public.completed_rides
  (user_id, title, vehicle, started_at, ended_at, duration_s, distance_m, ascent_m, descent_m, avg_speed_mps, geometry, photos, is_public)
values
  ('$RIDER', 'Road cycling – Pig Farm challenge', 'bike', now() - interval '5 hours', now(),
   17760, 71450, 845, 845, 5.4,
   '{"coordinates":[{"lng":-122.45,"lat":37.76},{"lng":-122.46,"lat":37.77},{"lng":-122.47,"lat":37.78},{"lng":-122.46,"lat":37.79}]}'::jsonb,
   '{}', true);
SQL
)"
```

Expected: insert returns `[]` (success).

- [ ] **Step 5: Manual smoke (preview, logged in as rider@hillwise.test):** open account menu → Activities → confirm the activity card renders with author "went cycling", time-ago + location label (reverse-geocoded), stat grid (Time/Distance/Speed/Ascent/Descent), a route-map thumbnail, and the like/comment/share footer. Tap the card → detail screen shows the same card. (Like/Follow are not wired until Phase 3.)

---

## Self-Review

- **Spec coverage (Phase 2):** activity-card with header/title/stat-grid/collage/footer → T3. author + location + counts → T2. time-ago → T1. Activities list as cards → T4. full detail → T5. Follow shown only for non-own when `showFollow` → T3 (wired in Phase 3). Like/comment/share handlers are optional props, wired in Phase 3.
- **Type consistency:** `ActivityMeta` (T2) consumed unchanged by `ActivityCard` (T3) and both screens (T4/T5). `ActivityCardProps` handler names (`onLike/onComment/onShare/onFollow/onPress`) stable. `loadActivityMeta(ride, viewerId)` signature identical across T4/T5.
- **Placeholders:** none — every code step is complete. Seed SQL in T6 is a verification aid, not app code.
- **No new migration:** Phase 2 reads existing tables (0014) and reverse-geocodes lazily; location is not persisted (acceptable — cached per ride id by react-query).
