// Bookmark (save) another rider's public route. Mirror of saved-rides.ts.
import { supabase } from '@/lib/supabase';

export async function bookmarkRoute(userId: string, routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_route_bookmarks')
    .insert({ user_id: userId, route_id: routeId });
  if (error) throw error;
}

export async function unbookmarkRoute(userId: string, routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_route_bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('route_id', routeId);
  if (error) throw error;
}

export async function isRouteBookmarked(userId: string, routeId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('saved_route_bookmarks')
    .select('route_id')
    .eq('user_id', userId)
    .eq('route_id', routeId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
