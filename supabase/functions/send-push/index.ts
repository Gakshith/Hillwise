// Edge function: deliver a push notification in response to a Supabase database
// webhook (row INSERT). Wire one webhook per source table (follows, ride_members,
// messages, activity_comments, route_comments) to POST here.
//
// Runs with the service role so it can read tokens/prefs across users. The routing
// rules mirror src/lib/push-message.ts (kept in sync by hand — a few lines, not
// worth a shared build across the Deno/RN boundary).
//
// Deploy: supabase functions deploy send-push  (SUPABASE_URL + SERVICE_ROLE_KEY
// secrets are injected automatically).

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

type Category = 'rides' | 'messages' | 'social';
type WebhookBody = { type: string; table: string; record: Record<string, any> | null };

const PREF_COLUMN: Record<Category, string> = {
  rides: 'notify_rides',
  messages: 'notify_messages',
  social: 'notify_social',
};

type Target = {
  actorId: string;
  recipientIds: string[];
  category: Category;
  title: string;
  body: string;
  url: string;
};

async function displayName(admin: SupabaseClient, userId: string): Promise<string> {
  const { data } = await admin
    .from('profiles')
    .select('full_name, username')
    .eq('id', userId)
    .maybeSingle();
  return data?.full_name || data?.username || 'Someone';
}

// Map an inserted row to who should be notified and with what. Returns null to skip.
async function resolveTarget(admin: SupabaseClient, table: string, r: Record<string, any>): Promise<Target | null> {
  switch (table) {
    case 'follows': {
      const name = await displayName(admin, r.follower_id);
      return {
        actorId: r.follower_id,
        recipientIds: [r.following_id],
        category: 'social',
        title: 'New follower',
        body: `${name} started following you`,
        url: `/user/${r.follower_id}`,
      };
    }
    case 'ride_members': {
      // Only a real join (the host is auto-added on ride creation).
      if (r.status !== 'going' || r.role === 'host') return null;
      const { data: ride } = await admin.from('rides').select('host_id, title').eq('id', r.ride_id).maybeSingle();
      if (!ride) return null;
      const name = await displayName(admin, r.user_id);
      return {
        actorId: r.user_id,
        recipientIds: [ride.host_id],
        category: 'rides',
        title: 'Someone joined your ride',
        body: `${name} joined “${ride.title}”`,
        url: `/ride/${r.ride_id}`,
      };
    }
    case 'activity_comments': {
      const { data: act } = await admin.from('completed_rides').select('user_id').eq('id', r.ride_id).maybeSingle();
      if (!act) return null;
      const name = await displayName(admin, r.user_id);
      return {
        actorId: r.user_id,
        recipientIds: [act.user_id],
        category: 'social',
        title: 'New comment',
        body: `${name} commented on your activity`,
        url: `/activity/${r.ride_id}`,
      };
    }
    case 'route_comments': {
      const { data: route } = await admin.from('saved_routes').select('user_id').eq('id', r.route_id).maybeSingle();
      if (!route) return null;
      const name = await displayName(admin, r.user_id);
      return {
        actorId: r.user_id,
        recipientIds: [route.user_id],
        category: 'social',
        title: 'New comment',
        body: `${name} commented on your route`,
        url: `/route/${r.route_id}`,
      };
    }
    case 'messages': {
      if (r.kind === 'system' || !r.sender_id) return null;
      const { data: thread } = await admin
        .from('message_threads')
        .select('kind, ride_id, guest_id, recipient_id')
        .eq('id', r.thread_id)
        .maybeSingle();
      if (!thread) return null;

      let recipients: string[] = [];
      if (thread.kind === 'dm') {
        recipients = [thread.guest_id, thread.recipient_id].filter(Boolean);
      } else {
        const { data: ride } = await admin.from('rides').select('host_id').eq('id', thread.ride_id).maybeSingle();
        const { data: members } = await admin
          .from('ride_members')
          .select('user_id')
          .eq('ride_id', thread.ride_id)
          .eq('status', 'going');
        recipients = [ride?.host_id, ...(members ?? []).map((m: any) => m.user_id)].filter(Boolean);
      }
      const name = await displayName(admin, r.sender_id);
      const preview = String(r.body ?? '').slice(0, 120);
      return {
        actorId: r.sender_id,
        recipientIds: recipients,
        category: 'messages',
        title: name,
        body: preview || 'Sent you a message',
        url: `/chat/${r.thread_id}`,
      };
    }
    default:
      return null;
  }
}

async function sendToRecipient(admin: SupabaseClient, t: Target, recipientId: string) {
  if (recipientId === t.actorId) return; // never notify the actor about their own action

  const { data: profile } = await admin
    .from('profiles')
    .select(PREF_COLUMN[t.category])
    .eq('id', recipientId)
    .maybeSingle();
  // Opt-out model: notify unless explicitly disabled.
  if (profile && (profile as any)[PREF_COLUMN[t.category]] === false) return;

  const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', recipientId);
  const messages = (tokens ?? []).map((row: any) => ({
    to: row.token,
    title: t.title,
    body: t.body,
    data: { url: t.url },
    sound: 'default',
  }));
  if (messages.length === 0) return;

  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  let payload: WebhookBody;
  try {
    payload = await req.json();
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (payload.type !== 'INSERT' || !payload.record) {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  const target = await resolveTarget(admin, payload.table, payload.record);
  if (!target) return new Response(JSON.stringify({ skipped: true }), { status: 200 });

  const unique = [...new Set(target.recipientIds)].filter(Boolean);
  await Promise.all(unique.map((id) => sendToRecipient(admin, target, id)));

  return new Response(JSON.stringify({ sent: unique.length }), { status: 200 });
});
