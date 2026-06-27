-- 0010: rider-to-rider DMs (ride-scoped) + inbox support.

-- 1. Second DM participant. Group threads leave it null.
alter table public.message_threads
  add column if not exists recipient_id uuid references auth.users(id) on delete cascade;

-- Backfill existing DMs: the implied recipient was always the ride's host.
update public.message_threads t
  set recipient_id = r.host_id
  from public.rides r
  where t.ride_id = r.id and t.kind = 'dm' and t.recipient_id is null;

-- 2. Uniqueness on the unordered {guest,recipient} pair per ride.
drop index if exists public.message_threads_dm_uniq;
create unique index if not exists message_threads_dm_pair_uniq
  on public.message_threads (ride_id, least(guest_id, recipient_id), greatest(guest_id, recipient_id))
  where kind = 'dm';

-- 3. Access: DM is now either participant.
create or replace function public.can_access_thread(p_thread_id uuid, p_uid uuid)
 returns boolean language sql stable security definer set search_path to '' as $function$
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
         (t.kind = 'dm' and (p_uid = t.guest_id or p_uid = t.recipient_id))
       )
  );
$function$;

-- 4. Open/locate a DM between the caller and any fellow ride participant.
create or replace function public.get_or_create_dm(p_ride_id uuid, p_other uuid)
 returns uuid language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid := auth.uid(); v_host uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_uid = p_other then raise exception 'cannot DM yourself'; end if;
  select host_id into v_host from public.rides where id = p_ride_id;
  if v_host is null then raise exception 'ride not found'; end if;
  if not (v_uid = v_host or exists (select 1 from public.ride_members m
            where m.ride_id = p_ride_id and m.user_id = v_uid
              and m.status in ('going','waitlisted'))) then
    raise exception 'not a ride participant';
  end if;
  if not (p_other = v_host or exists (select 1 from public.ride_members m
            where m.ride_id = p_ride_id and m.user_id = p_other
              and m.status in ('going','waitlisted'))) then
    raise exception 'recipient is not a ride participant';
  end if;
  select id into v_id from public.message_threads
   where ride_id = p_ride_id and kind = 'dm'
     and least(guest_id, recipient_id) = least(v_uid, p_other)
     and greatest(guest_id, recipient_id) = greatest(v_uid, p_other);
  if v_id is null then
    insert into public.message_threads (ride_id, kind, guest_id, recipient_id)
      values (p_ride_id, 'dm', v_uid, p_other) returning id into v_id;
  end if;
  return v_id;
end; $function$;
revoke execute on function public.get_or_create_dm(uuid, uuid) from anon, public;
grant execute on function public.get_or_create_dm(uuid, uuid) to authenticated;

-- 5. Inbox: every thread the caller can see, with last message + DM counterpart.
create or replace function public.list_my_threads()
 returns table(thread_id uuid, ride_id uuid, kind text, ride_title text,
   other_id uuid, other_name text, other_avatar text,
   last_body text, last_kind text, last_at timestamptz)
 language sql stable security definer set search_path to '' as $function$
  with mine as (
    select t.id, t.ride_id, t.kind, t.guest_id, t.recipient_id, r.title,
      case when t.kind = 'dm'
        then case when t.guest_id = auth.uid() then t.recipient_id else t.guest_id end
        else null end as other
    from public.message_threads t
    join public.rides r on r.id = t.ride_id
    where public.can_access_thread(t.id, auth.uid())
  ),
  last as (
    select distinct on (m.thread_id) m.thread_id, m.body, m.kind, m.created_at
    from public.messages m order by m.thread_id, m.created_at desc
  )
  select mine.id, mine.ride_id, mine.kind, mine.title,
    mine.other, coalesce(p.full_name, p.username), p.avatar_url,
    last.body, last.kind, last.created_at
  from mine
  left join last on last.thread_id = mine.id
  left join public.profiles p on p.id = mine.other
  order by last.created_at desc nulls last;
$function$;
revoke execute on function public.list_my_threads() from anon, public;
grant execute on function public.list_my_threads() to authenticated;

-- 6. Old host-only RPC superseded by get_or_create_dm.
drop function if exists public.get_or_create_dm_thread(uuid);
