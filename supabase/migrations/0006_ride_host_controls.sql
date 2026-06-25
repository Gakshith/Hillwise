-- 0006_ride_host_controls.sql — Group Rides 1b: host-control + approval RPCs.
-- Additive only: new functions; no table or policy changes. Membership writes stay
-- RPC-only (ride_members has no direct write policy).

-- Approve a pending join request (host only). Goes 'going' if room, else 'waitlisted'.
create or replace function public.approve_member(p_ride_id uuid, p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_ride public.rides; v_status text; v_outcome text;
begin
  if not public.is_ride_host(p_ride_id, auth.uid()) then raise exception 'not the host'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  select status into v_status from public.ride_members
    where ride_id = p_ride_id and user_id = p_user_id;
  if v_status is distinct from 'pending' then raise exception 'no pending request for this user'; end if;
  if v_ride.capacity is null or v_ride.going_count < v_ride.capacity then v_outcome := 'going';
  else v_outcome := 'waitlisted';
  end if;
  update public.ride_members set status = v_outcome, updated_at = now()
    where ride_id = p_ride_id and user_id = p_user_id;
  return v_outcome;
end; $$;

-- Decline a pending request (host only).
create or replace function public.decline_member(p_ride_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_ride_host(p_ride_id, auth.uid()) then raise exception 'not the host'; end if;
  update public.ride_members set status = 'declined', updated_at = now()
    where ride_id = p_ride_id and user_id = p_user_id and status = 'pending';
end; $$;

-- Remove a member (host only). Promotes the oldest waitlister if a going spot frees.
create or replace function public.remove_member(p_ride_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ride public.rides; v_role text; v_status text; v_promote uuid;
begin
  if not public.is_ride_host(p_ride_id, auth.uid()) then raise exception 'not the host'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'ride not found'; end if;
  select role, status into v_role, v_status from public.ride_members
    where ride_id = p_ride_id and user_id = p_user_id;
  if not found then return; end if;
  if v_role = 'host' then raise exception 'cannot remove the host'; end if;

  update public.ride_members set status = 'removed', updated_at = now()
    where ride_id = p_ride_id and user_id = p_user_id;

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

-- Cancel a ride (host only). Soft state; preserves history.
create or replace function public.cancel_ride(p_ride_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_ride_host(p_ride_id, auth.uid()) then raise exception 'not the host'; end if;
  update public.rides set status = 'cancelled', updated_at = now() where id = p_ride_id;
end; $$;

revoke execute on function public.approve_member(uuid, uuid) from anon, public;
revoke execute on function public.decline_member(uuid, uuid) from anon, public;
revoke execute on function public.remove_member(uuid, uuid) from anon, public;
revoke execute on function public.cancel_ride(uuid) from anon, public;
grant execute on function public.approve_member(uuid, uuid) to authenticated;
grant execute on function public.decline_member(uuid, uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.cancel_ride(uuid) to authenticated;
