-- 0019: rider stats aggregation. Heavy roll-up runs in Postgres, not the client.
--
-- Period aggregates (week / month / all) plus all-time personal records over a
-- rider's completed rides. The "current streak" is derived client-side from ride
-- dates (pure, unit-tested) so this stays a simple aggregate.

create or replace function public.get_rider_stats(p_user uuid, p_period text default 'all')
returns table (
  distance_m    double precision,
  ascent_m      double precision,
  duration_s    bigint,
  ride_count    int,
  pr_distance_m double precision,
  pr_ascent_m   double precision
)
language sql stable security definer set search_path to '' as $function$
  with win as (
    select case p_period
      when 'week'  then date_trunc('week', now())
      when 'month' then date_trunc('month', now())
      else 'epoch'::timestamptz
    end as since
  )
  select
    coalesce(sum(cr.distance_m) filter (where cr.started_at >= win.since), 0),
    coalesce(sum(cr.ascent_m)   filter (where cr.started_at >= win.since), 0),
    coalesce(sum(cr.duration_s) filter (where cr.started_at >= win.since), 0)::bigint,
    count(*)                    filter (where cr.started_at >= win.since)::int,
    coalesce(max(cr.distance_m), 0),  -- PRs are all-time, not period-bound
    coalesce(max(cr.ascent_m), 0)
  from win
  left join public.completed_rides cr on cr.user_id = p_user;
$function$;

grant execute on function public.get_rider_stats(uuid, text) to authenticated;
