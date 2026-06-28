// Flat per-route comments. Author display info fetched in a second profiles
// query (same approach as src/lib/messages.ts) rather than a PostgREST embed.
import { supabase } from '@/lib/supabase';

export type RouteComment = {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  authorName: string;
  avatarUrl: string | null;
};

export async function listRouteComments(routeId: string): Promise<RouteComment[]> {
  const { data: rows, error } = await supabase
    .from('route_comments')
    .select('id, body, created_at, user_id')
    .eq('route_id', routeId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const comments = rows ?? [];

  const ids = [...new Set(comments.map((c) => c.user_id))];
  const authors = new Map<string, { name: string; avatar: string | null }>();
  if (ids.length > 0) {
    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url')
      .in('id', ids);
    if (pErr) throw pErr;
    for (const p of profiles ?? []) {
      authors.set(p.id, { name: p.full_name ?? p.username ?? 'Rider', avatar: p.avatar_url });
    }
  }

  return comments.map((c) => ({
    id: c.id,
    body: c.body,
    createdAt: c.created_at,
    userId: c.user_id,
    authorName: authors.get(c.user_id)?.name ?? 'Rider',
    avatarUrl: authors.get(c.user_id)?.avatar ?? null,
  }));
}

export async function addRouteComment(routeId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('route_comments')
    .insert({ route_id: routeId, user_id: userId, body });
  if (error) throw error;
}

export async function deleteRouteComment(id: string): Promise<void> {
  const { error } = await supabase.from('route_comments').delete().eq('id', id);
  if (error) throw error;
}
