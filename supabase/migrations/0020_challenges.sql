-- 0020: challenges — joinable goals (distance / elevation / rides) with progress,
-- leaderboards, and a completion "badge" (a participant row with completed_at set;
-- no separate badge table needed).

-- 1. Tables -------------------------------------------------------------------
create table if not exists public.challenges (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 2000),
  type        text not null check (type in ('distance', 'elevation', 'rides')),
  target      double precision not null check (target > 0), -- meters, meters, or ride count
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  cover_url   text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.challenge_participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  progress     double precision not null default 0,
  joined_at    timestamptz not null default now(),
  completed_at timestamptz,
  primary key (challenge_id, user_id)
);
create index if not exists challenge_participants_user_idx on public.challenge_participants (user_id);

-- 2. RLS ----------------------------------------------------------------------
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;

drop policy if exists challenges_select on public.challenges;
create policy challenges_select on public.challenges for select using (true);

drop policy if exists challenges_insert on public.challenges;
create policy challenges_insert on public.challenges for insert to authenticated
  with check (created_by = auth.uid());

-- Leaderboards are public; users join/leave only their own row. Progress is only
-- ever written by the security-definer RPC below (which bypasses RLS).
drop policy if exists cp_select on public.challenge_participants;
create policy cp_select on public.challenge_participants for select using (true);

drop policy if exists cp_insert on public.challenge_participants;
create policy cp_insert on public.challenge_participants for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists cp_delete on public.challenge_participants;
create policy cp_delete on public.challenge_participants for delete to authenticated
  using (user_id = auth.uid());

-- 3. Progress recompute -------------------------------------------------------
-- Roll a rider's completed_rides up against each challenge they've joined, set
-- progress, and stamp completed_at the first time they cross the target.
create or replace function public.recompute_challenge_progress(p_user uuid)
returns void language plpgsql security definer set search_path to '' as $function$
begin
  update public.challenge_participants cp
     set progress = sub.val,
         completed_at = case
           when sub.val >= c.target and cp.completed_at is null then now()
           else cp.completed_at
         end
    from public.challenges c,
         lateral (
           select coalesce(case c.type
             when 'distance'  then sum(cr.distance_m)
             when 'elevation' then sum(cr.ascent_m)
             when 'rides'     then count(*)::double precision
           end, 0) as val
           from public.completed_rides cr
           where cr.user_id = p_user
             and cr.started_at >= c.starts_at
             and cr.started_at <= c.ends_at
         ) sub
   where cp.challenge_id = c.id
     and cp.user_id = p_user;
end;
$function$;

grant execute on function public.recompute_challenge_progress(uuid) to authenticated;

-- 4. Join / leave -------------------------------------------------------------
create or replace function public.join_challenge(p_challenge uuid)
returns void language plpgsql security definer set search_path to '' as $function$
begin
  insert into public.challenge_participants (challenge_id, user_id)
  values (p_challenge, auth.uid())
  on conflict (challenge_id, user_id) do nothing;
  perform public.recompute_challenge_progress(auth.uid());
end;
$function$;

grant execute on function public.join_challenge(uuid) to authenticated;

create or replace function public.leave_challenge(p_challenge uuid)
returns void language sql security definer set search_path to '' as $function$
  delete from public.challenge_participants
   where challenge_id = p_challenge and user_id = auth.uid();
$function$;

grant execute on function public.leave_challenge(uuid) to authenticated;
