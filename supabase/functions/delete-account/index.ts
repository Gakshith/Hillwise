// Edge function: permanently delete the calling user's account.
// Apple Guideline 5.1.1(v) and Google Play require an in-app account-deletion path.
//
// Deleting a row from auth.users cascades to every table with an ON DELETE CASCADE
// FK to it (profiles, routes, rides, messages, activities, …). Deleting an auth user
// requires the service-role key, which must never ship in the client bundle — hence
// this server-side function.
//
// Deploy: supabase functions deploy delete-account  (or via the Management API).
// The SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY secrets are injected automatically.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const json = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json(401, { error: 'Missing authorization header.' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  // Identify the caller from their JWT, then delete that exact user.
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const { data: { user }, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !user) return json(401, { error: 'Invalid session.' });

  const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
  if (delErr) return json(500, { error: delErr.message });

  return json(200, { ok: true });
});
