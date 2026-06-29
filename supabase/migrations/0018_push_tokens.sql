-- 0018: push notification tokens + per-user notification preferences.
--
-- Each device registers an Expo push token; the send-push edge function looks
-- these up (with the service role) to deliver notifications. Preferences let a
-- user mute categories of notifications.

-- 1. Push tokens --------------------------------------------------------------
create table if not exists public.push_tokens (
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null,
  platform   text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

comment on table public.push_tokens is 'Expo push tokens per device, owner-readable only.';

alter table public.push_tokens enable row level security;

-- Owner-only: a user manages only their own device tokens.
drop policy if exists push_tokens_select on public.push_tokens;
create policy push_tokens_select on public.push_tokens for select to authenticated
  using (user_id = auth.uid());

drop policy if exists push_tokens_insert on public.push_tokens;
create policy push_tokens_insert on public.push_tokens for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists push_tokens_update on public.push_tokens;
create policy push_tokens_update on public.push_tokens for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists push_tokens_delete on public.push_tokens;
create policy push_tokens_delete on public.push_tokens for delete to authenticated
  using (user_id = auth.uid());

drop trigger if exists push_tokens_set_updated_at on public.push_tokens;
create trigger push_tokens_set_updated_at
  before update on public.push_tokens
  for each row execute function public.set_updated_at();

-- 2. Notification preferences (on the existing profile) -----------------------
alter table public.profiles
  add column if not exists notify_rides    boolean not null default true,
  add column if not exists notify_messages boolean not null default true,
  add column if not exists notify_social   boolean not null default true;
