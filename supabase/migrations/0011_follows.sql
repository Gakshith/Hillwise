-- 0011: user follow graph.

create table if not exists public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);

alter table public.follows enable row level security;

drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows for select using (true);

drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid());

drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- Counts + whether the caller follows the target.
create or replace function public.follow_stats(p_user uuid)
 returns table(followers int, following int, is_following boolean)
 language sql stable security definer set search_path to '' as $function$
  select
    (select count(*) from public.follows where following_id = p_user)::int,
    (select count(*) from public.follows where follower_id = p_user)::int,
    exists (select 1 from public.follows where follower_id = auth.uid() and following_id = p_user);
$function$;
grant execute on function public.follow_stats(uuid) to authenticated, anon;
