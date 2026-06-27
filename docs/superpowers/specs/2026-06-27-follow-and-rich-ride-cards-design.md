# Follow System + Rich Ride Cards Design

Date: 2026-06-27
Status: Approved

## Context
User wants Komoot-style social polish. Decomposed: the screenshots are 3 big subsystems
(activity feed + ride tracking, challenges, collections) — all added to the roadmap, NOT built
now (the activity feed needs ride recording that doesn't exist). Two honest, scoped slices ship
now: a **follow system** (the social-graph foundation) and a **rich Rides feed card** restyle
using real data.

## Slice A — Follow system
### Schema — migration 0011_follows.sql
- `follows (follower_id uuid, following_id uuid, created_at timestamptz default now(),
  primary key (follower_id, following_id), check (follower_id <> following_id))`, both FK
  `auth.users(id) on delete cascade`.
- RLS: select `using (true)` (counts are public); insert `with check (follower_id = auth.uid())`;
  delete `using (follower_id = auth.uid())`.
- RPC `follow_stats(p_user uuid) returns table(followers int, following int, is_following bool)`
  (security definer, stable) — counts + whether `auth.uid()` follows `p_user`.

### Data layer — `src/lib/follows.ts`
- `followUser(myId, targetId)`: insert row.
- `unfollowUser(myId, targetId)`: delete row.
- `getFollowStats(targetId)`: rpc `follow_stats` → `{ followers, following, isFollowing }`.

### UI — `src/app/user/[id].tsx`
- Below name/bio: a counts row — `N followers · M following`.
- A **Follow / Following** toggle button (primary when not following, secondary when following),
  optimistic via react-query mutation invalidating `['follow-stats', id]`. Hidden when viewing self.

## Slice B — Rich Rides cards
### `src/components/ride-card.tsx` restyle
- **Cover:** when `ride.route` set, render `RouteMap` (coordinates + profile, height ~140) as a
  cover image; else a themed band with the vehicle Ionicon.
- **Body:** title; `formatStartAt` + `formatTimeRange` (when endAt); meet label.
- **Stats row:** when route — `formatStat(distanceM, ascentM)` (mi / ft) + an effort pill colored
  by `bucketColor(effortBucket)`; always — `going` count (+ "· full (waitlist)" when full).
- Whole card stays tappable → ride detail. Real data only — no likes/comments invented (comments
  already exist as the ride's group chat).

## Testing
- DB (live): `follows` insert/delete obey RLS; `follow_stats` returns correct counts + is_following.
- tsc + jest green; export:web OK.
- Browser: follow another rider → count +1, button flips to Following → unfollow reverts; Rides
  feed shows cover map + stats on rides with a route.

## Roadmap (added, not built)
- Activity feed + ride tracking (record distance/speed/ascent/photos → feed posts).
- Challenges (joinable, progress, participants).
- Collections / Highlights.

## Risks
- `follow_stats` counts are two `count(*)` per call — fine at this scale; denormalize to a
  profile counter if it ever shows up hot. (ponytail: counts query, denormalize if hot.)
- RideCard cover uses the Static Images API per card — already URL-capped; fine for a 50-item feed.
