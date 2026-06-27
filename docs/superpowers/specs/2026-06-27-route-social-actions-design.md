# Route Social Actions — Comment / Save / Share

Date: 2026-06-27
Status: Approved (design)
Branch base: `feat/group-rides`

## Goal

Add a Comment / Save / Share action row to **routes**, mirroring the existing ride
action row (`src/components/ride-actions.tsx`). Unlike rides, routes are currently
**private** (`saved_routes` RLS = owner-only), so this slice turns a saved route into
a *shareable social object*: a public-read share link, flat per-route comments, and the
ability to save (bookmark) another rider's public route.

## Why this isn't a clean copy of rides

- Ride "Save" bookmarks **someone else's** ride; routes had no equivalent because no
  one but the owner could see a route.
- Ride "Comment" jumps into the ride's **group chat thread**; routes have no thread.
- Ride "Share" links a publicly-visible ride; route links were dead for other users
  because of owner-only RLS.

So the work is: make routes shareable, give them comments, and give them bookmarks.

## Decisions

- **Comment** = flat comment list (Strava-style), not a chat thread.
- **Save** = bookmark by reference (join table), not a copy of the geometry. Mirrors
  `saved_rides`. If the owner deletes the route, the bookmark disappears (cascade).
- **Sharing privacy** = explicit `is_public` flag, default `false`. Routes are private
  until the owner taps Share. No blanket "all routes readable".
- **No unshare in v1** — once shared, the link stays live (add later if asked).
- **Comment delete** = author only; no owner moderation in v1.

## Data model — migration `0013_route_social.sql`

### `saved_routes`: add public flag + public read

```sql
alter table public.saved_routes
  add column if not exists is_public boolean not null default false;

-- RLS policies OR together: owners keep full access via the existing
-- "Users manage their own saved routes" (for all) policy; this adds read
-- access for everyone else, but ONLY to shared routes.
drop policy if exists saved_routes_public_select on public.saved_routes;
create policy saved_routes_public_select
  on public.saved_routes for select to authenticated
  using (is_public);
```

### `route_comments` (new)

```sql
create table if not exists public.route_comments (
  id         uuid primary key default gen_random_uuid(),
  route_id   uuid not null references public.saved_routes(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

alter table public.route_comments enable row level security;

-- read/insert allowed if you can see the route (public OR you own it)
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
```

### `saved_route_bookmarks` (new) — exact mirror of `saved_rides`

```sql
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

Apply via Supabase Management API (`curl` + `$SUPABASE_ACCESS_TOKEN`), then regen
TypeScript types from the same API (matches existing repo workflow; MCP runs unauthed).

## Lib layer

- `src/lib/routes.ts`
  - `setRouteShared(routeId: string)` — `update saved_routes set is_public = true where id = ?`
    (owner-only via existing manage-own policy).
  - `listBookmarkedRoutes(userId)` — joins `saved_route_bookmarks` → `saved_routes`,
    returns the same `SavedRoute` shape `listSavedRoutes` returns, for the "Saved from
    others" section. (Keep `listSavedRoutes` owner-only as-is.)
- `src/lib/route-comments.ts` (new)
  - `listRouteComments(routeId): Promise<RouteComment[]>` (joined with author display
    name + avatar, matching how ride/chat author info is surfaced today).
  - `addRouteComment(routeId, userId, body): Promise<void>`
  - `deleteRouteComment(id): Promise<void>`
- `src/lib/saved-route-bookmarks.ts` (new) — mirror `src/lib/saved-rides.ts`
  - `isRouteBookmarked(userId, routeId): Promise<boolean>`
  - `bookmarkRoute(userId, routeId): Promise<void>`
  - `unbookmarkRoute(userId, routeId): Promise<void>`

## UI

- `src/components/route-actions.tsx` (new) — mirrors `ride-actions.tsx`.
  - Props: `{ routeId, title, ownerId }`. Determine `isOwner = ownerId === session.user.id`.
  - **Owner**: Comment + Share (no Save — already theirs).
  - **Visitor**: Comment + Save + Share.
  - Comment → `router.push('/route/${routeId}/comments')`.
  - Save → toggle bookmark (react-query, same shape as RideActions save).
  - Share → owner: `setRouteShared(routeId)` then share `/route/${routeId}` link; visitor:
    link already public, share directly. Reuse the `shareRide` link/clipboard logic.
- Route detail screen restructure for Expo Router nesting:
  - Move `src/app/route/[id].tsx` → `src/app/route/[id]/index.tsx` (unchanged content +
    mount `<RouteActions>` below stats).
  - Add `src/app/route/[id]/comments.tsx` — flat comment list (FlatList) + compose box,
    react-query backed by `route-comments.ts`.
- `src/app/saved-routes.tsx` — add a "Saved from others" section rendering
  `listBookmarkedRoutes`.

## Visitor edge cases

- Visitor opens a route that is not public and not theirs → RLS returns null →
  existing "Route not found." copy. Acceptable.
- `getSavedRoute` already returns `user_id` (select *), so `ownerId` is available to
  the action row.

## Testing (TDD, RED → GREEN)

- `route-comments` lib: list returns rows; add inserts with `user_id`.
- `saved-route-bookmarks` lib: mirror `saved-rides` tests (is/bookmark/unbookmark).
- `routes.setRouteShared`: issues the expected update.
- `route-actions` component: owner renders 2 buttons (Comment, Share); visitor renders 3
  (Comment, Save, Share).
- Keep the full suite green (122 tests today), tsc clean, web SPA build green.

## Out of scope

- Unshare / privacy toggle UI.
- Owner moderation of others' comments.
- Comment likes, replies/threading, notifications.
- Copy-to-my-routes (we bookmark by reference instead).
