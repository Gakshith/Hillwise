-- Demo public Bay Area routes so the Explore screen looks populated. Geometry is a
-- generated 9-point polyline from origin→dest (enough for static-map thumbnails and
-- map overlays). Owned by the first existing user. Safe to re-run: skips if the demo
-- routes already exist (matched by label).
do $$
declare uid uuid;
begin
  select user_id into uid from public.saved_routes order by created_at limit 1;
  if uid is null then select id into uid from auth.users limit 1; end if;
  if uid is null then raise notice 'no user available to own seed routes'; return; end if;

  insert into public.saved_routes
    (user_id, origin_label, origin_lng, origin_lat, dest_label, dest_lng, dest_lat,
     vehicle, distance_m, ascent_m, descent_m, effort_score, effort_bucket, geometry,
     is_public, rating, rating_count, completed_count, surface)
  select uid, r.name, r.olng, r.olat, r.name, r.dlng, r.dlat,
     r.vehicle, r.dist, r.ascent, r.descent, r.escore, r.ebucket,
     jsonb_build_object(
       'distanceM', r.dist,
       'coordinates', (
         select jsonb_agg(jsonb_build_object(
           'lng', r.olng + (r.dlng - r.olng) * g / 8.0,
           'lat', r.olat + (r.dlat - r.olat) * g / 8.0)
           order by g)
         from generate_series(0, 8) g)),
     true, r.rating, r.rcount, r.ccount, r.surface
  from (values
    ('Fern Creek and Hillside Loop', -122.5710::float, 37.8920::float, -122.5630::float, 37.8990::float, 'walk',   4926::float, 30::float,  30::float, 10, 'Easy',     4.9, 485, 485, 'gravel'),
    ('Coastal Trail',                -122.5060,        37.7850,        -122.4990,        37.7900,        'walk',   7050,        122,        118,       18, 'Easy',     4.9, 372, 372, 'mixed'),
    ('Golden Gate Park Cruise',      -122.4860,        37.7690,        -122.4540,        37.7710,        'bike',   6000,        40,         40,        14, 'Easy',     4.6, 612, 540, 'paved'),
    ('Sausalito Waterfront',         -122.4850,        37.8590,        -122.4790,        37.8650,        'bike',   5500,        60,         60,        15, 'Easy',     4.7, 288, 250, 'paved'),
    ('Embarcadero Loop',             -122.3930,        37.7950,        -122.3870,        37.8050,        'scooter',4000,        20,         20,         9, 'Easy',     4.4, 410, 360, 'paved'),
    ('Lake Merced Loop',             -122.4930,        37.7280,        -122.4850,        37.7350,        'bike',   7200,        50,         50,        16, 'Easy',     4.5, 333, 300, 'paved'),
    ('Twin Peaks Climb',             -122.4470,        37.7510,        -122.4420,        37.7560,        'bike',   8000,        280,        260,       42, 'Moderate', 4.8, 521, 480, 'paved'),
    ('Bernal Heights Climb',         -122.4150,        37.7430,        -122.4100,        37.7480,        'bike',   5000,        180,        170,       33, 'Moderate', 4.6, 244, 210, 'paved'),
    ('Presidio Hills',               -122.4660,        37.7980,        -122.4580,        37.8030,        'bike',   9000,        250,        240,       40, 'Moderate', 4.7, 398, 360, 'mixed'),
    ('Angel Island Perimeter',       -122.4300,        37.8640,        -122.4230,        37.8700,        'bike',   8800,        240,        230,       39, 'Moderate', 4.9, 460, 420, 'gravel'),
    ('Pacifica Coast Run',           -122.4990,        37.6110,        -122.4920,        37.6180,        'bike',  11000,        200,        190,       44, 'Moderate', 4.8, 357, 320, 'mixed'),
    ('Marin Headlands Loop',         -122.4990,        37.8260,        -122.5200,        37.8350,        'bike',  19000,        520,        510,       72, 'Hard',     4.9, 690, 640, 'mixed'),
    ('Tilden Park Ridge',            -122.2450,        37.9010,        -122.2380,        37.9090,        'bike',  22000,        600,        590,       80, 'Hard',     4.8, 405, 380, 'gravel'),
    ('Mount Tam Summit',             -122.5960,        37.9230,        -122.5780,        37.9290,        'bike',  25000,        760,        740,       92, 'Hard',     5.0, 815, 760, 'mixed')
  ) as r(name, olng, olat, dlng, dlat, vehicle, dist, ascent, descent, escore, ebucket, rating, rcount, ccount, surface)
  where not exists (
    select 1 from public.saved_routes s where s.origin_label = r.name and s.is_public
  );
end $$;
