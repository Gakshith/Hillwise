import type { GeocodeResult } from '@/lib/mapbox';
import type { SavedRoute } from '@/lib/saved-route-view';
import { supabase } from '@/lib/supabase';
import type { PlannedRoute, Vehicle } from '@/lib/types';

export type SaveRouteInput = {
  origin: GeocodeResult;
  dest: GeocodeResult;
  vehicle: Vehicle;
  route: PlannedRoute;
};

export async function saveRoute(userId: string, input: SaveRouteInput) {
  const { origin, dest, vehicle, route } = input;
  const { stats } = route.effort;
  const row = {
    user_id: userId,
    origin_label: origin.label,
    origin_lng: origin.lng,
    origin_lat: origin.lat,
    dest_label: dest.label,
    dest_lng: dest.lng,
    dest_lat: dest.lat,
    vehicle,
    distance_m: stats.distanceM,
    ascent_m: stats.ascentM,
    descent_m: stats.descentM,
    effort_score: route.effort.score,
    effort_bucket: route.effort.bucket,
    geometry: route.geometry,
    profile: route.profile,
  };
  const { error } = await supabase.from('saved_routes').insert(row);
  if (error) throw new Error(error.message);
}

export async function getSavedRoute(id: string): Promise<SavedRoute | null> {
  const { data, error } = await supabase
    .from('saved_routes')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SavedRoute) ?? null;
}

export async function listSavedRoutes(userId: string): Promise<SavedRoute[]> {
  const { data, error } = await supabase
    .from('saved_routes')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedRoute[];
}

export async function setRouteShared(routeId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_routes')
    .update({ is_public: true })
    .eq('id', routeId);
  if (error) throw new Error(error.message);
}

export async function listBookmarkedRoutes(userId: string): Promise<SavedRoute[]> {
  const { data, error } = await supabase
    .from('saved_route_bookmarks')
    .select('saved_routes(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  // PostgREST types the to-one embed as an array; at runtime it's a single
  // object. Normalize both shapes to a flat SavedRoute[].
  return (data ?? []).flatMap((row) => {
    const embed = (row as unknown as { saved_routes: SavedRoute | SavedRoute[] | null }).saved_routes;
    if (!embed) return [];
    return Array.isArray(embed) ? embed : [embed];
  });
}
