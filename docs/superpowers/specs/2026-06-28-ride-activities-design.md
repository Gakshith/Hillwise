# Ride Activities — GPS Recording, Activity Cards, Region Feed

Date: 2026-06-28
Status: Approved (design)
Branch base: `feat/group-rides`

## Goal

Record completed rides via live GPS during follow-mode navigation, then surface them as
Komoot-style activity cards — in the rider's own Activities list and in an "Interesting in
your region" feed of nearby riders' public activities, with like / comment / share / follow.

This is the roadmap's "Activity feed + ride tracking" slice. Today `completed-activities.tsx`
is an empty-state placeholder; there is no activities table, no recording, no card.

Built in **3 phases**, each independently shippable. One spec; one plan per phase.

## Reused infrastructure (do not rebuild)

- `src/hooks/use-watch-location.ts` — live GPS `{lng,lat}` via `expo-location` watch.
- `src/lib/geo-distance.ts` — `haversineMeters(a,b)` and `nearbyRides(rides, origin)` (the
  nearest-first ordering already used by the Discover feed).
- Storage upload pattern from `src/lib/messages.ts` `sendImageMessage`:
  `fetch(uri) → blob → supabase.storage.from(bucket).upload(path, blob) → getPublicUrl`.
- `expo-image-picker` `launchImageLibraryAsync` (used in `src/app/profile/edit.tsx`).
- `src/components/route-map.tsx` — draws a track from `{lng,lat}[]` (route-map thumbnail).
- Follow + comment patterns from the route-social slice (`follows`, `route_comments`,
  `saved_rides` RLS shapes) — mirror them.
- `src/lib/units.ts` — `metersToMiles`, `metersToFeet`, etc.

## Global constraints

- Node ≥ 22. Supabase project `rsjchyjyhxbpssfzobzf`; apply SQL via Management API curl with
  `$SUPABASE_ACCESS_TOKEN`, regen types from the same token.
- All data access imports `import { supabase } from '@/lib/supabase';`.
- `npm run typecheck` has 2 KNOWN pre-existing `.css` errors (nav-map.web.tsx, theme.ts) —
  "clean" means no errors beyond those.
- Plain commits, no `Co-Authored-By` trailer. Keep the full jest suite green.

## Data model — migration `0014_activities.sql`

### `completed_rides`

```sql
create table if not exists public.completed_rides (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  title         text not null,
  vehicle       text not null,
  started_at    timestamptz not null,
  ended_at      timestamptz not null,
  duration_s    integer not null,
  distance_m    double precision not null,
  ascent_m      double precision not null,
  descent_m     double precision not null,
  avg_speed_mps double precision not null,
  geometry      jsonb not null,                 -- { coordinates: [{lng,lat}], ... }
  photos        text[] not null default '{}',   -- ordered Storage public URLs
  is_public     boolean not null default true,
  created_at    timestamptz not null default now()
);

alter table public.completed_rides enable row level security;

-- owner full access
drop policy if exists completed_rides_owner on public.completed_rides;
create policy completed_rides_owner on public.completed_rides for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- public read (region feed) — only public activities of others
drop policy if exists completed_rides_public_select on public.completed_rides;
create policy completed_rides_public_select on public.completed_rides for select to authenticated
  using (is_public);

create index if not exists completed_rides_user_idx on public.completed_rides (user_id, created_at desc);
create index if not exists completed_rides_public_idx on public.completed_rides (is_public, created_at desc);
```

### `activity_likes` (mirror `saved_rides`)

```sql
create table if not exists public.activity_likes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  ride_id    uuid not null references public.completed_rides(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ride_id)
);
alter table public.activity_likes enable row level security;
-- select: anyone who can see the activity may read its likes (for counts)
drop policy if exists activity_likes_select on public.activity_likes;
create policy activity_likes_select on public.activity_likes for select to authenticated
  using (exists (select 1 from public.completed_rides r
    where r.id = ride_id and (r.is_public or r.user_id = auth.uid())));
drop policy if exists activity_likes_write on public.activity_likes;
create policy activity_likes_insert on public.activity_likes for insert to authenticated
  with check (user_id = auth.uid());
create policy activity_likes_delete on public.activity_likes for delete to authenticated
  using (user_id = auth.uid());
```

### `activity_comments` (mirror `route_comments`)

```sql
create table if not exists public.activity_comments (
  id         uuid primary key default gen_random_uuid(),
  ride_id    uuid not null references public.completed_rides(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);
alter table public.activity_comments enable row level security;
drop policy if exists activity_comments_select on public.activity_comments;
create policy activity_comments_select on public.activity_comments for select to authenticated
  using (exists (select 1 from public.completed_rides r
    where r.id = ride_id and (r.is_public or r.user_id = auth.uid())));
drop policy if exists activity_comments_insert on public.activity_comments;
create policy activity_comments_insert on public.activity_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.completed_rides r
    where r.id = ride_id and (r.is_public or r.user_id = auth.uid())));
drop policy if exists activity_comments_delete on public.activity_comments;
create policy activity_comments_delete on public.activity_comments for delete to authenticated
  using (user_id = auth.uid());
create index if not exists activity_comments_ride_idx on public.activity_comments (ride_id, created_at);
```

### Storage

New bucket `activity-photos` (public read). Upload path `${userId}/${Date.now()}-${i}.jpg`,
same helper shape as `chat-images`.

---

## Phase 1 — Record a ride (gates everything)

**Outcome:** finishing a follow-mode ride creates a real `completed_rides` row; Activities
list shows saved rides as simple rows.

### Recording

- `src/hooks/use-ride-recorder.ts`: wraps an `expo-location` watch (High accuracy,
  `timeInterval: 2000, distanceInterval: 5`), accumulating points
  `{ lng, lat, alt: number | null, t: number }` into a ref-backed array. Exposes
  `{ start(), stop(): RecordedTrack, points, isRecording }`. `RecordedTrack = { points: TrackPoint[] }`.
- `src/lib/ride-stats.ts` (pure, TDD):
  - `rideStats(track: RecordedTrack): { distanceM, durationS, avgSpeedMps, ascentM, descentM }`.
  - distance = Σ `haversineMeters` between consecutive points.
  - durationS = `(lastT - firstT)/1000`.
  - avgSpeedMps = distanceM / max(durationS, 1).
  - ascent/descent = Σ positive/negative `alt` deltas where `|delta| ≥ ASCENT_NOISE_M` (=1).
    Null altitudes are skipped (no contribution).
  - `ASCENT_NOISE_M` is an exported tunable constant (GPS altitude is noisy; see hardware note).

### Finish flow

- `navigate.tsx`: replace the recorder source — drive the map from `use-ride-recorder`
  points (start on mount, the last point is the live position). "Stop" → confirm
  ("Finish ride?" / "Discard"). On Finish: stash the `RecordedTrack` (module singleton
  `src/lib/recorded-ride.ts`, same pattern as `active-route.ts`) and `router.replace('/activity/finish')`.
- `src/app/activity/finish.tsx`: reads the stashed track, computes `rideStats`, shows a
  `route-map` preview of the track + the stat grid + a title `TextInput` (default
  `"<Vehicle> ride"`) + "Add photos" (ImagePicker, multi). Save → `createCompletedRide`,
  then `router.replace('/activity/<id>')`. Discard → clear + `router.replace('/(tabs)')`.

### Data access

- `src/lib/activities.ts`:
  - `createCompletedRide(input): Promise<string>` — uploads photos to `activity-photos`,
    inserts the row, returns id. `input = { userId, title, vehicle, startedAt, endedAt,
    track, stats, photoUris, isPublic }`.
  - `listMyActivities(userId): Promise<CompletedRide[]>`.
  - `getActivity(id): Promise<CompletedRide | null>`.
  - `CompletedRide = Database['public']['Tables']['completed_rides']['Row']`.
- `src/lib/activity-photos.ts`: `uploadActivityPhotos(userId, uris): Promise<string[]>`
  (reuse the fetch→blob→upload→getPublicUrl pattern).

### UI (Phase 1)

- `completed-activities.tsx`: query `listMyActivities`, render rows (title + date + stat
  summary via `units`), each linking to `/activity/<id>` (detail lands in Phase 2; in
  Phase 1 a minimal detail screen is fine).

### ⚠️ Hardware reality

Browser geolocation usually returns `null` or noisy `altitude` → web ascent/descent ≈ 0.
On device altitude is real. `ASCENT_NOISE_M` stays tunable. Distance/duration/speed work
everywhere. Do not block the feature on web altitude.

---

## Phase 2 — Activity card + detail

- `src/components/activity-card.tsx` — matches the reference screenshot:
  - Header: avatar, `"<name> went cycling"`, time-ago, location text, globe (visibility),
    and a Follow button when the activity is not the viewer's and not already followed
    (reuse the follow lib).
  - Title (the activity title).
  - Stat grid: Time / Distance / Speed / Ascent / Descent (formatted via `units`).
  - Photo collage: 1 large + up to 2 stacked; the route-map thumbnail (from `geometry`)
    rendered as a tile when ≤ N photos, or overlaid on the last photo.
  - Footer: ♥ + like count, 💬 + comment count, Share.
  - Props are data-only; no data fetching inside the card (feed/detail pass it in).
- `src/app/activity/[id].tsx` (full detail): track map, all photos, full stats, comment
  list (Phase 3 wires comments; Phase 2 detail renders stats + photos + map).
- `completed-activities.tsx` upgrades from rows to `activity-card`.

---

## Phase 3 — Region feed + social

- `src/lib/activity-feed.ts`: `listRegionActivities(origin: LngLat | null): Promise<CompletedRide[]>`
  — public activities from **other** users; if `origin` present, order nearest-start-first
  using `haversineMeters` (reuse `geo-distance` like the Discover feed), else by recency.
- Home `(tabs)/index.tsx`: an "Interesting in your region" section rendering `activity-card`s
  from `listRegionActivities` (uses `getCurrentLocation`).
- Social libs:
  - `src/lib/activity-likes.ts`: `isActivityLiked`, `likeActivity`, `unlikeActivity`,
    `activityLikeCount` (mirror `saved-route-bookmarks`).
  - `src/lib/activity-comments.ts`: `listActivityComments`, `addActivityComment`,
    `deleteActivityComment` (mirror `route-comments`, incl. the second-query author merge).
  - Wire like toggle + count and comment list/compose into `activity-card` footer +
    `/activity/[id]`.
  - Share = `Linking.createURL('/activity/<id>')` (reuse the route-actions share helper).
  - Visibility toggle on own activity → `setActivityPublic(id, isPublic)` updates `is_public`.

---

## Testing (TDD per phase)

- Phase 1: `ride-stats` (distance from haversine sum; duration; avg speed; ascent/descent
  with the noise threshold; null-altitude skip). `activities.createCompletedRide` inserts
  the expected row + calls photo upload. `use-ride-recorder` accumulation (point append).
- Phase 2: `activity-card` renders name/title/stats/like+comment counts; Follow shows only
  for other users' activities.
- Phase 3: `activity-feed` orders nearest-first when origin given, recency otherwise, and
  excludes the viewer's own rides. `activity-likes`/`activity-comments` lib tests (mirror
  the route-social tests). Keep the full suite green; typecheck clean; web export green.

## Out of scope (deliberate cuts)

- No pause/resume or auto-pause mid-ride; no segments/laps; no GPX import/export.
- No background recording (foreground follow-mode only in v1).
- No notifications; no like-on-comment; no reply threading.
- No post-save editing (delete + re-record); deletion of own activity is allowed but a
  delete-UI is Phase 3 optional.
- No map-tile caching / offline.
