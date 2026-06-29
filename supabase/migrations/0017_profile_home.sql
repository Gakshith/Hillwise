-- Profile "Home" address powers the planner's Home suggestion. All additive.
alter table public.profiles
  add column if not exists home_label text,
  add column if not exists home_lng   double precision,
  add column if not exists home_lat   double precision;
