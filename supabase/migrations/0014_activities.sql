-- 0014: ride activities — completed_rides, likes, comments, photos bucket.

-- 1. Completed rides (recorded GPS activities).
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
  geometry      jsonb not null,
  photos        text[] not null default '{}',
  is_public     boolean not null default true,
  created_at    timestamptz not null default now()
);

alter table public.completed_rides enable row level security;

drop policy if exists completed_rides_owner on public.completed_rides;
create policy completed_rides_owner on public.completed_rides for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists completed_rides_public_select on public.completed_rides;
create policy completed_rides_public_select on public.completed_rides for select to authenticated
  using (is_public);

create index if not exists completed_rides_user_idx on public.completed_rides (user_id, created_at desc);
create index if not exists completed_rides_public_idx on public.completed_rides (is_public, created_at desc);

-- 2. Activity likes (mirror saved_rides).
create table if not exists public.activity_likes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  ride_id    uuid not null references public.completed_rides(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ride_id)
);
alter table public.activity_likes enable row level security;
drop policy if exists activity_likes_select on public.activity_likes;
create policy activity_likes_select on public.activity_likes for select to authenticated
  using (exists (select 1 from public.completed_rides r
    where r.id = ride_id and (r.is_public or r.user_id = auth.uid())));
drop policy if exists activity_likes_insert on public.activity_likes;
create policy activity_likes_insert on public.activity_likes for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists activity_likes_delete on public.activity_likes;
create policy activity_likes_delete on public.activity_likes for delete to authenticated
  using (user_id = auth.uid());

-- 3. Activity comments (mirror route_comments).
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

-- 4. Activity photos bucket (public read, owner-folder write).
insert into storage.buckets (id, name, public)
values ('activity-photos', 'activity-photos', true)
on conflict (id) do nothing;

drop policy if exists "activity photos public read" on storage.objects;
create policy "activity photos public read" on storage.objects for select to public
  using (bucket_id = 'activity-photos');

drop policy if exists "activity photos owner write" on storage.objects;
create policy "activity photos owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'activity-photos' and (storage.foldername(name))[1] = auth.uid()::text);
