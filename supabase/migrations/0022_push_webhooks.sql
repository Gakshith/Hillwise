-- 0022: fire the send-push edge function on inserts that should notify someone.
--
-- Implemented with pg_net directly (rather than Supabase's supabase_functions
-- webhook layer) so it lives in version control. The trigger builds the same
-- {type, table, record} body the function expects.
--
-- NOTE: __ANON_KEY__ is replaced with the project's *public* anon key at apply
-- time (kept out of git per the no-secrets rule). send-push runs with verify_jwt
-- = false; the header is sent only to satisfy the functions gateway.

create extension if not exists pg_net;

create or replace function public.notify_send_push()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
  perform net.http_post(
    url     := 'https://rsjchyjyhxbpssfzobzf.supabase.co/functions/v1/send-push',
    body    := jsonb_build_object('type', TG_OP, 'table', TG_TABLE_NAME, 'record', to_jsonb(NEW)),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer __ANON_KEY__'
    ),
    timeout_milliseconds := 5000
  );
  return NEW;
end;
$function$;

drop trigger if exists send_push_on_follow on public.follows;
create trigger send_push_on_follow after insert on public.follows
  for each row execute function public.notify_send_push();

drop trigger if exists send_push_on_ride_member on public.ride_members;
create trigger send_push_on_ride_member after insert on public.ride_members
  for each row execute function public.notify_send_push();

drop trigger if exists send_push_on_message on public.messages;
create trigger send_push_on_message after insert on public.messages
  for each row execute function public.notify_send_push();

drop trigger if exists send_push_on_activity_comment on public.activity_comments;
create trigger send_push_on_activity_comment after insert on public.activity_comments
  for each row execute function public.notify_send_push();

drop trigger if exists send_push_on_route_comment on public.route_comments;
create trigger send_push_on_route_comment after insert on public.route_comments
  for each row execute function public.notify_send_push();
