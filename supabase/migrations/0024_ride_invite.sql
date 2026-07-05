-- 0024: public teaser for invite links. Possessing the link = possessing the
-- ride UUID (128-bit), so this exposes teaser fields for ANY ride id — but
-- teaser fields only: no roster, no chat, no meet coordinates (label only).

create or replace function public.ride_invite_view(p_ride uuid)
returns table (
  title text, start_at timestamptz, end_at timestamptz, meet_label text,
  vehicle text, status text, going_count int, capacity int,
  host_name text, host_avatar text,
  distance_m double precision, ascent_m double precision
)
language sql stable security definer set search_path to '' as $$
  select
    r.title, r.start_at, r.end_at, r.meet_label,
    r.vehicle, r.status, r.going_count, r.capacity,
    coalesce(p.full_name, p.username, 'A rider') as host_name,
    p.avatar_url as host_avatar,
    (r.route->>'distanceM')::double precision as distance_m,
    (r.route->>'ascentM')::double precision as ascent_m
  from public.rides r
  left join public.profiles p on p.id = r.host_id
  where r.id = p_ride;
$$;
grant execute on function public.ride_invite_view(uuid) to anon, authenticated;
