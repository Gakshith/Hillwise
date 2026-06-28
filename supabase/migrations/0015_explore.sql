-- Explore screen: seeded discovery attributes on routes + collections.

-- 1. Seeded discovery columns on saved_routes.
alter table public.saved_routes
  add column if not exists rating          numeric,
  add column if not exists rating_count    integer not null default 0,
  add column if not exists completed_count integer not null default 0,
  add column if not exists surface         text;

-- Seed plausible values for existing public routes so the UI looks full.
update public.saved_routes set
  rating          = round((4.2 + random() * 0.7)::numeric, 1),
  rating_count    = (50 + floor(random() * 600))::int,
  completed_count = (40 + floor(random() * 500))::int,
  surface         = (array['paved','gravel','mixed'])[1 + floor(random() * 3)::int]
where is_public = true and rating is null;

-- 2. Collections.
create table if not exists public.collections (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  subtitle   text,
  cover_url  text,
  center_lat double precision,
  center_lng double precision,
  created_at timestamptz not null default now()
);
alter table public.collections enable row level security;
drop policy if exists collections_select on public.collections;
create policy collections_select on public.collections for select to public using (true);

create table if not exists public.collection_routes (
  collection_id uuid not null references public.collections(id) on delete cascade,
  route_id      uuid not null references public.saved_routes(id) on delete cascade,
  position      integer not null default 0,
  primary key (collection_id, route_id)
);
alter table public.collection_routes enable row level security;
drop policy if exists collection_routes_select on public.collection_routes;
create policy collection_routes_select on public.collection_routes for select to public using (true);

-- 3. Seed Bay Area collections (cover photos are royalty-free Unsplash hotlinks).
insert into public.collections (title, subtitle, cover_url, center_lat, center_lng)
values
  ('Bay Area Ridge Trail — Hiking the backbone of The Bay',
   'Ridge-line routes with the best views', 'https://images.unsplash.com/photo-1551632811-561732d1e306?w=800',
   37.83, -122.48),
  ('Coastal classics', 'Ocean-side rides from the Headlands to Pacifica',
   'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800', 37.76, -122.51),
  ('City climbs', 'Short, punchy hills inside San Francisco',
   'https://images.unsplash.com/photo-1521747116042-5a810fda9664?w=800', 37.77, -122.43)
on conflict do nothing;
