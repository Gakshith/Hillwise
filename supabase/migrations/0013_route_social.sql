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
