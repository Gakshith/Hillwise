// Flat per-activity comments. Author names fetched in a second profiles query
// (same approach as src/lib/route-comments.ts).
import { supabase } from '@/lib/supabase';

export type ActivityComment = {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  authorName: string;
};

export async function listActivityComments(rideId: string): Promise<ActivityComment[]> {
  const { data: rows, error } = await supabase
    .from('activity_comments')
    .select('id, body, created_at, user_id')
    .eq('ride_id', rideId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const comments = rows ?? [];

  const ids = [...new Set(comments.map((c) => c.user_id))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, username')
      .in('id', ids);
    if (pErr) throw pErr;
    for (const p of profiles ?? []) names.set(p.id, p.full_name ?? p.username ?? 'Rider');
  }

  return comments.map((c) => ({
    id: c.id,
    body: c.body,
    createdAt: c.created_at,
    userId: c.user_id,
    authorName: names.get(c.user_id) ?? 'Rider',
  }));
}

export async function addActivityComment(rideId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('activity_comments')
    .insert({ ride_id: rideId, user_id: userId, body });
  if (error) throw error;
}

export async function deleteActivityComment(id: string): Promise<void> {
  const { error } = await supabase.from('activity_comments').delete().eq('id', id);
  if (error) throw error;
}
