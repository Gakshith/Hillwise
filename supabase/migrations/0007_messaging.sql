-- 0007_messaging.sql — Phase 2: per-ride group chat + DM-the-host + system messages.
-- Additive; reuses the RLS-helper pattern from 0005. Realtime via supabase_realtime.

-- 1. Tables -------------------------------------------------------------------
create table if not exists public.message_threads (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  kind text not null check (kind in ('group','dm')),
  guest_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
-- one group thread per ride; one dm thread per (ride, guest)
create unique index if not exists message_threads_group_uniq
  on public.message_threads (ride_id) where kind = 'group';
create unique index if not exists message_threads_dm_uniq
  on public.message_threads (ride_id, guest_id) where kind = 'dm';
create index if not exists message_threads_ride_idx on public.message_threads (ride_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.message_threads(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  kind text not null default 'text' check (kind in ('text','system')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_thread_idx on public.messages (thread_id, created_at);

-- 2. Access helper (security definer; recursion-safe) -------------------------
create or replace function public.can_access_thread(p_thread_id uuid, p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1
      from public.message_threads t
      join public.rides r on r.id = t.ride_id
     where t.id = p_thread_id
       and (
         (t.kind = 'group' and (
            r.host_id = p_uid
            or exists (select 1 from public.ride_members m
                         where m.ride_id = r.id and m.user_id = p_uid and m.status = 'going')))
         or
         (t.kind = 'dm' and (r.host_id = p_uid or t.guest_id = p_uid))
       )
  );
$$;
grant execute on function public.can_access_thread(uuid, uuid) to anon, authenticated;

-- 3. RLS ----------------------------------------------------------------------
alter table public.message_threads enable row level security;
alter table public.messages enable row level security;

drop policy if exists threads_select on public.message_threads;
create policy threads_select on public.message_threads for select
  using (public.can_access_thread(id, auth.uid()));
-- No direct insert/update/delete on threads: group via trigger, dm via RPC.

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select
  using (public.can_access_thread(thread_id, auth.uid()));

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert
  with check (
    sender_id = auth.uid() and kind = 'text'
    and public.can_access_thread(thread_id, auth.uid())
  );

-- 4. Group-thread auto-create + backfill --------------------------------------
create or replace function public.tg_create_group_thread()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.message_threads (ride_id, kind) values (new.id, 'group')
  on conflict do nothing;
  return new;
end; $$;
revoke execute on function public.tg_create_group_thread() from anon, authenticated, public;

drop trigger if exists rides_create_group_thread on public.rides;
create trigger rides_create_group_thread after insert on public.rides
  for each row execute function public.tg_create_group_thread();

insert into public.message_threads (ride_id, kind)
  select id, 'group' from public.rides r
   where not exists (select 1 from public.message_threads t
                       where t.ride_id = r.id and t.kind = 'group');

-- 5. DM thread (lazy, via RPC) ------------------------------------------------
create or replace function public.get_or_create_dm_thread(p_ride_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_host uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select host_id into v_host from public.rides where id = p_ride_id;
  if v_host is null then raise exception 'ride not found'; end if;
  if v_host = v_uid then raise exception 'host has no DM with self'; end if;
  select id into v_id from public.message_threads
    where ride_id = p_ride_id and kind = 'dm' and guest_id = v_uid;
  if v_id is null then
    insert into public.message_threads (ride_id, kind, guest_id)
    values (p_ride_id, 'dm', v_uid) returning id into v_id;
  end if;
  return v_id;
end; $$;
revoke execute on function public.get_or_create_dm_thread(uuid) from anon, public;
grant execute on function public.get_or_create_dm_thread(uuid) to authenticated;

-- 6. System messages ----------------------------------------------------------
create or replace function public.post_system_message(p_ride_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_thread uuid;
begin
  select id into v_thread from public.message_threads
    where ride_id = p_ride_id and kind = 'group';
  if v_thread is not null then
    insert into public.messages (thread_id, sender_id, kind, body)
    values (v_thread, null, 'system', p_body);
  end if;
end; $$;
revoke execute on function public.post_system_message(uuid, text) from anon, authenticated, public;

create or replace function public.tg_member_system_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if new.role = 'host' then return null; end if;
  if new.status = 'going' and (TG_OP = 'INSERT' or old.status is distinct from 'going') then
    select coalesce(full_name, username, 'A rider') into v_name
      from public.profiles where id = new.user_id;
    perform public.post_system_message(new.ride_id, coalesce(v_name,'A rider') || ' joined the ride');
  elsif TG_OP = 'UPDATE' and new.status = 'left' and old.status is distinct from 'left' then
    select coalesce(full_name, username, 'A rider') into v_name
      from public.profiles where id = new.user_id;
    perform public.post_system_message(new.ride_id, coalesce(v_name,'A rider') || ' left the ride');
  end if;
  return null;
end; $$;
revoke execute on function public.tg_member_system_message() from anon, authenticated, public;

drop trigger if exists ride_members_system_message on public.ride_members;
create trigger ride_members_system_message after insert or update on public.ride_members
  for each row execute function public.tg_member_system_message();

-- cancel_ride also posts a system message (redefine from 0006)
create or replace function public.cancel_ride(p_ride_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_ride_host(p_ride_id, auth.uid()) then raise exception 'not the host'; end if;
  update public.rides set status = 'cancelled', updated_at = now() where id = p_ride_id;
  perform public.post_system_message(p_ride_id, 'The host cancelled this ride');
end; $$;

-- 7. Realtime -----------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
