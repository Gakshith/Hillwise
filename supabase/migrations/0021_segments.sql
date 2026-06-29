-- 0021: segments — named stretches of road (often climbs) with a per-rider
-- effort leaderboard (KOM/QOM = fastest time). Geometry is stored as jsonb
-- points and matched against recorded rides in TypeScript (haversine), mirroring
-- how routes already store geometry. (A PostGIS upgrade can replace the matcher
-- later without changing this schema's shape.)

create table if not exists public.segments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 120),
  created_by  uuid references public.profiles(id) on delete set null,
  distance_m  double precision not null,
  ascent_m    double precision not null,
  points      jsonb not null,          -- [{ lng, lat }, ...]
  start_lng   double precision not null,
  start_lat   double precision not null,
  end_lng     double precision not null,
  end_lat     double precision not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.segment_efforts (
  id                uuid primary key default gen_random_uuid(),
  segment_id        uuid not null references public.segments(id) on delete cascade,
  user_id           uuid not null references public.profiles(id) on delete cascade,
  completed_ride_id uuid not null references public.completed_rides(id) on delete cascade,
  elapsed_s         integer not null check (elapsed_s >= 0),
  recorded_at       timestamptz not null default now(),
  unique (segment_id, completed_ride_id)
);
create index if not exists segment_efforts_segment_idx on public.segment_efforts (segment_id, elapsed_s);
create index if not exists segment_efforts_user_idx on public.segment_efforts (user_id);

-- RLS: segments + efforts are public (leaderboards); riders write their own.
alter table public.segments enable row level security;
alter table public.segment_efforts enable row level security;

drop policy if exists segments_select on public.segments;
create policy segments_select on public.segments for select using (true);

drop policy if exists segments_insert on public.segments;
create policy segments_insert on public.segments for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists efforts_select on public.segment_efforts;
create policy efforts_select on public.segment_efforts for select using (true);

drop policy if exists efforts_insert on public.segment_efforts;
create policy efforts_insert on public.segment_efforts for insert to authenticated
  with check (user_id = auth.uid());

-- Leaderboard: each rider's best (fastest) effort on a segment, ranked.
create or replace function public.segment_leaderboard(p_segment uuid)
returns table (user_id uuid, best_s int, full_name text, avatar_url text)
language sql stable security definer set search_path to '' as $function$
  select e.user_id, min(e.elapsed_s) as best_s, p.full_name, p.avatar_url
    from public.segment_efforts e
    join public.profiles p on p.id = e.user_id
   where e.segment_id = p_segment
   group by e.user_id, p.full_name, p.avatar_url
   order by best_s asc;
$function$;

grant execute on function public.segment_leaderboard(uuid) to authenticated, anon;
