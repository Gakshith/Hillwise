-- 0012: bookmark (save) rides.

create table if not exists public.saved_rides (
  user_id uuid not null references auth.users(id) on delete cascade,
  ride_id uuid not null references public.rides(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ride_id)
);

alter table public.saved_rides enable row level security;

drop policy if exists saved_rides_select on public.saved_rides;
create policy saved_rides_select on public.saved_rides for select to authenticated
  using (user_id = auth.uid());

drop policy if exists saved_rides_insert on public.saved_rides;
create policy saved_rides_insert on public.saved_rides for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists saved_rides_delete on public.saved_rides;
create policy saved_rides_delete on public.saved_rides for delete to authenticated
  using (user_id = auth.uid());
