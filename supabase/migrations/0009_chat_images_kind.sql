-- 0009: allow image messages + a public chat-images storage bucket.

-- Widen the kind check to include 'image' (0007 allowed only 'text','system').
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages
  add constraint messages_kind_check check (kind in ('text','system','image'));

-- Sender insert policy (0007 allowed only kind='text'); allow images too.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert
  with check (
    sender_id = auth.uid() and kind in ('text','image')
    and public.can_access_thread(thread_id, auth.uid())
  );

-- Public bucket for chat images.
insert into storage.buckets (id, name, public)
  values ('chat-images', 'chat-images', true)
  on conflict (id) do nothing;

-- Public read; authenticated upload. ponytail: any authed user may upload;
-- message-row RLS gates who can read the URL. Tighten to thread members if abused.
drop policy if exists chat_images_read on storage.objects;
create policy chat_images_read on storage.objects for select
  using (bucket_id = 'chat-images');

drop policy if exists chat_images_insert on storage.objects;
create policy chat_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images');
