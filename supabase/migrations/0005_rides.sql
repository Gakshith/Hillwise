-- 0005_rides.sql — Group Rides Phase 1: rides + ride_members, RLS, triggers, RPCs.
-- profiles is already publicly readable (0001), so rosters/public profiles need no extra policy.
-- Reuses the hardened public.set_updated_at() (0001/0003) for updated_at maintenance.

-- 1. Tables -------------------------------------------------------------------
create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 2000),
  vehicle text not null check (vehicle in ('bike','ebike','scooter','walk')),
  start_at timestamptz not null,
  meet_label text not null check (char_length(meet_label) between 1 and 200),
  meet_lat double precision not null,
  meet_lng double precision not null,
  join_policy text not null default 'open' check (join_policy in ('open','approval')),
  visibility text not null default 'public' check (visibility in ('public','unlisted')),
  capacity int check (capacity is null or capacity > 0),
  status text not null default 'open' check (status in ('open','cancelled','completed')),
  route jsonb,
  going_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rides_status_start_idx on public.rides (status, start_at);
create index if not exists rides_host_idx on public.rides (host_id);
create index if not exists rides_visibility_start_idx on public.rides (visibility, start_at);

create table if not exists public.ride_members (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('host','member')),
  status text not null check (status in ('going','pending','waitlisted','left','removed','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ride_id, user_id)
);

create index if not exists ride_members_ride_status_idx on public.ride_members (ride_id, status);
create index if not exists ride_members_user_status_idx on public.ride_members (user_id, status);

-- 2. updated_at (reuse existing hardened function) ----------------------------
drop trigger if exists rides_set_updated_at on public.rides;
create trigger rides_set_updated_at before update on public.rides
  for each row execute function public.set_updated_at();
drop trigger if exists ride_members_set_updated_at on public.ride_members;
create trigger ride_members_set_updated_at before update on public.ride_members
  for each row execute function public.set_updated_at();

-- 3. denormalized going_count -------------------------------------------------
create or replace function public.tg_refresh_going_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r_id uuid;
begin
  r_id := coalesce(new.ride_id, old.ride_id);
  update public.rides
     set going_count = (select count(*) from public.ride_members
                          where ride_id = r_id and status = 'going')
   where id = r_id;
  return null;
end; $$;
revoke execute on function public.tg_refresh_going_count() from anon, authenticated, public;

drop trigger if exists ride_members_going_count on public.ride_members;
create trigger ride_members_going_count
  after insert or update or delete on public.ride_members
  for each row execute function public.tg_refresh_going_count();

-- 4. host becomes a 'going' member on ride creation ---------------------------
create or replace function public.tg_add_host_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ride_members (ride_id, user_id, role, status)
  values (new.id, new.host_id, 'host', 'going');
  return new;
end; $$;
revoke execute on function public.tg_add_host_member() from anon, authenticated, public;

drop trigger if exists rides_add_host_member on public.rides;
create trigger rides_add_host_member after insert on public.rides
  for each row execute function public.tg_add_host_member();

-- 5. recursion-safe RLS helpers (security definer bypasses RLS on inner tables)
create or replace function public.is_ride_member(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.ride_members m
                   where m.ride_id = p_ride_id and m.user_id = p_uid
                     and m.status in ('going','pending','waitlisted'));
$$;

create or replace function public.is_ride_host(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.rides r where r.id = p_ride_id and r.host_id = p_uid);
$$;

create or replace function public.can_see_ride(p_ride_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.rides r
     where r.id = p_ride_id
       and (r.visibility = 'public' or r.host_id = p_uid
            or public.is_ride_member(p_ride_id, p_uid))
  );
$$;

grant execute on function public.is_ride_member(uuid, uuid) to anon, authenticated;
grant execute on function public.is_ride_host(uuid, uuid) to anon, authenticated;
grant execute on function public.can_see_ride(uuid, uuid) to anon, authenticated;

-- 6. RLS ----------------------------------------------------------------------
alter table public.rides enable row level security;
alter table public.ride_members enable row level security;

drop policy if exists rides_select on public.rides;
create policy rides_select on public.rides for select
  using (visibility = 'public' or public.is_ride_member(id, auth.uid()));

drop policy if exists rides_insert on public.rides;
create policy rides_insert on public.rides for insert with check (host_id = auth.uid());

drop policy if exists rides_update on public.rides;
create policy rides_update on public.rides for update using (host_id = auth.uid());

drop policy if exists rides_delete on public.rides;
create policy rides_delete on public.rides for delete using (host_id = auth.uid());

drop policy if exists ride_members_select on public.ride_members;
create policy ride_members_select on public.ride_members for select
  using (
    public.can_see_ride(ride_id, auth.uid())
    and (status = 'going' or user_id = auth.uid()
         or public.is_ride_host(ride_id, auth.uid()))
  );
-- No direct insert/update/delete policies on ride_members: all writes go via RPC.

-- 7. RPCs ---------------------------------------------------------------------
create or replace function public.join_ride(p_ride_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ride public.rides;
  v_uid uuid := auth.uid();
  v_existing text;
  v_outcome text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  if v_ride.host_id = v_uid then raise exception 'host already in the ride'; end if;
  if v_ride.status <> 'open' then raise exception 'ride is not open'; end if;
  if v_ride.start_at <= now() then raise exception 'ride has already started'; end if;

  select status into v_existing from public.ride_members
    where ride_id = p_ride_id and user_id = v_uid;
  if v_existing in ('going','pending','waitlisted') then return v_existing; end if;

  if v_ride.join_policy = 'approval' then v_outcome := 'pending';
  elsif v_ride.capacity is null or v_ride.going_count < v_ride.capacity then v_outcome := 'going';
  else v_outcome := 'waitlisted';
  end if;

  insert into public.ride_members (ride_id, user_id, role, status)
  values (p_ride_id, v_uid, 'member', v_outcome)
  on conflict (ride_id, user_id) do update set status = excluded.status, updated_at = now();
  return v_outcome;
end; $$;

create or replace function public.leave_ride(p_ride_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_role text; v_status text; v_ride public.rides; v_promote uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  select role, status into v_role, v_status from public.ride_members
    where ride_id = p_ride_id and user_id = v_uid;
  if not found then return; end if;
  if v_role = 'host' then raise exception 'host cannot leave; cancel or transfer instead'; end if;

  update public.ride_members set status = 'left', updated_at = now()
    where ride_id = p_ride_id and user_id = v_uid;

  if v_status = 'going' and v_ride.capacity is not null then
    select user_id into v_promote from public.ride_members
      where ride_id = p_ride_id and status = 'waitlisted'
      order by created_at asc limit 1;
    if v_promote is not null then
      update public.ride_members set status = 'going', updated_at = now()
        where ride_id = p_ride_id and user_id = v_promote;
    end if;
  end if;
end; $$;

revoke execute on function public.join_ride(uuid) from anon, public;
revoke execute on function public.leave_ride(uuid) from anon, public;
grant execute on function public.join_ride(uuid) to authenticated;
grant execute on function public.leave_ride(uuid) to authenticated;
