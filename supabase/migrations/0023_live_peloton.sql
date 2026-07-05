-- 0023: Live Peloton — real-time group-ride positions.
-- Broadcast channel carries the firehose; these tables hold the latest-position
-- snapshot (one row per rider) for late-join + spectator + reconnect. No history.

create table if not exists public.live_ride_sessions (
  ride_id          uuid primary key references public.rides(id) on delete cascade,
  started_by       uuid not null references auth.users(id),
  started_at       timestamptz not null default now(),
  ended_at         timestamptz,
  spectator_token  uuid not null default gen_random_uuid(),
  no_drop          boolean not null default false,
  regroup_lng      double precision,
  regroup_lat      double precision
);

create table if not exists public.live_ride_members (
  ride_id     uuid not null references public.rides(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  lng         double precision not null,
  lat         double precision not null,
  speed_mps   real,
  heading     real,
  is_live     boolean not null default true,
  updated_at  timestamptz not null default now(),
  primary key (ride_id, user_id)
);

-- Active membership helper (going/host on the ride).
create or replace function public.is_active_ride_member(p_ride uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.ride_members m
    where m.ride_id = p_ride and m.user_id = p_uid and m.status = 'going'
  ) or exists (
    select 1 from public.rides r where r.id = p_ride and r.host_id = p_uid
  );
$$;

alter table public.live_ride_sessions enable row level security;
alter table public.live_ride_members  enable row level security;

-- Sessions: members read; initiator/host write.
create policy lrs_select on public.live_ride_sessions for select
  using (public.is_active_ride_member(ride_id, auth.uid()));
drop policy if exists lrs_insert on public.live_ride_sessions;
create policy lrs_insert on public.live_ride_sessions for insert to authenticated
  with check (
    started_by = auth.uid()
    and public.is_active_ride_member(ride_id, auth.uid())
  );
drop policy if exists lrs_update on public.live_ride_sessions;
create policy lrs_update on public.live_ride_sessions for update to authenticated
  using (
    started_by = auth.uid()
    or exists (select 1 from public.rides r where r.id = ride_id and r.host_id = auth.uid())
  )
  with check (
    started_by = auth.uid()
    or exists (select 1 from public.rides r where r.id = ride_id and r.host_id = auth.uid())
  );

-- Members: ride members read; a user writes only their own row.
create policy lrm_select on public.live_ride_members for select
  using (public.is_active_ride_member(ride_id, auth.uid()));
create policy lrm_upsert_ins on public.live_ride_members for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_ride_member(ride_id, auth.uid()));
create policy lrm_upsert_upd on public.live_ride_members for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Spectator read: token-gated, no auth required. Security definer bypasses RLS
-- but only exposes rows for the ride matching a live (not-ended) token.
create or replace function public.peloton_spectator_view(p_token uuid)
returns table (ride_id uuid, user_id uuid, lng double precision, lat double precision,
               speed_mps real, heading real, is_live boolean, updated_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select m.ride_id, m.user_id, m.lng, m.lat, m.speed_mps, m.heading, m.is_live, m.updated_at
  from public.live_ride_members m
  join public.live_ride_sessions s on s.ride_id = m.ride_id
  where s.spectator_token = p_token and s.ended_at is null and m.is_live;
$$;
grant execute on function public.peloton_spectator_view(uuid) to anon, authenticated;
