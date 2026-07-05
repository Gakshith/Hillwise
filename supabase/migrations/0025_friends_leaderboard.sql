-- 0025: weekly friends leaderboard. Security INVOKER — completed_rides is
-- public-read, so normal RLS applies and no definer escalation is needed.
-- Aggregates the caller + everyone the caller follows over [p_start, p_end).

create or replace function public.friends_leaderboard(p_start timestamptz, p_end timestamptz)
returns table (
  user_id uuid, name text, avatar_url text,
  distance_m double precision, ascent_m double precision, rides int
)
language sql stable security invoker set search_path to public as $$
  with cohort as (
    select auth.uid() as uid
    union
    select following_id from public.follows where follower_id = auth.uid()
  )
  select
    cr.user_id,
    coalesce(p.full_name, p.username, 'A rider') as name,
    p.avatar_url,
    sum(cr.distance_m)::double precision as distance_m,
    sum(cr.ascent_m)::double precision as ascent_m,
    count(*)::int as rides
  from public.completed_rides cr
  join cohort c on c.uid = cr.user_id
  left join public.profiles p on p.id = cr.user_id
  where cr.started_at >= p_start and cr.started_at < p_end
  group by cr.user_id, p.full_name, p.username, p.avatar_url;
$$;
grant execute on function public.friends_leaderboard(timestamptz, timestamptz) to authenticated;
