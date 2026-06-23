-- HillWise routes: default vehicle on profiles + saved routes.

alter table public.profiles
  add column if not exists default_vehicle text not null default 'bike';

create table if not exists public.saved_routes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  origin_label  text not null,
  origin_lng    double precision not null,
  origin_lat    double precision not null,
  dest_label    text not null,
  dest_lng      double precision not null,
  dest_lat      double precision not null,
  vehicle       text not null,
  distance_m    double precision not null,
  ascent_m      double precision not null,
  descent_m     double precision not null,
  effort_score  integer not null,
  effort_bucket text not null,
  geometry      jsonb not null,
  created_at    timestamptz not null default now()
);

alter table public.saved_routes enable row level security;

drop policy if exists "Users manage their own saved routes" on public.saved_routes;
create policy "Users manage their own saved routes"
  on public.saved_routes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists saved_routes_user_idx
  on public.saved_routes (user_id, created_at desc);
