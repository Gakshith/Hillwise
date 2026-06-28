// Explore discovery queries. No PostGIS — public routes are fetched coarsely then
// sorted/filtered/paginated in JS by haversine distance from the search center.
// ponytail: O(n) JS sort; move to a PostGIS RPC only if public-route volume grows large.
import { supabase } from '@/lib/supabase';
import { difficultyFromMetrics, type Difficulty } from '@/lib/difficulty';
import type { LngLat, Vehicle } from '@/lib/types';

const MI = 1609.34;
const FT = 0.3048;
const ROW_CAP = 500;

export type ExploreRoute = {
  id: string;
  name: string;
  distanceM: number;
  ascentM: number;
  descentM: number;
  vehicle: Vehicle;
  rating: number | null;
  ratingCount: number;
  completedCount: number;
  surface: string | null;
  difficulty: Difficulty;
  durationMin: number;
  distanceMi: number;
  geometry: { coordinates: LngLat[] | number[][] };
  originLng: number;
  originLat: number;
  distanceFromCenterMi: number;
};

export type ExploreFilters = {
  difficulty?: Difficulty[];
  vehicle?: Vehicle[];
  minDistanceMi?: number;
  maxDistanceMi?: number;
  minAscentFt?: number;
  maxAscentFt?: number;
  surface?: string[];
};

export type Collection = {
  id: string;
  title: string;
  subtitle: string | null;
  coverUrl: string | null;
  centerLat: number | null;
  centerLng: number | null;
};

export function haversineMi(a: LngLat, b: LngLat): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Rough trip-time estimate by vehicle for the "01:19 h" display.
const SPEED_MPH: Record<Vehicle, number> = { bike: 11, ebike: 15, scooter: 12, walk: 3 };

function toExplore(row: any, near: LngLat): ExploreRoute {
  const distanceMi = row.distance_m / MI;
  const speed = SPEED_MPH[row.vehicle as Vehicle] ?? 11;
  return {
    id: row.id,
    name: row.origin_label,
    distanceM: row.distance_m,
    ascentM: row.ascent_m,
    descentM: row.descent_m,
    vehicle: row.vehicle,
    rating: row.rating ?? null,
    ratingCount: row.rating_count ?? 0,
    completedCount: row.completed_count ?? 0,
    surface: row.surface ?? null,
    difficulty: difficultyFromMetrics(row.distance_m, row.ascent_m),
    durationMin: Math.round((distanceMi / speed) * 60),
    distanceMi,
    geometry: row.geometry,
    originLng: row.origin_lng,
    originLat: row.origin_lat,
    distanceFromCenterMi: haversineMi(near, { lng: row.origin_lng, lat: row.origin_lat }),
  };
}

function passes(r: ExploreRoute, f: ExploreFilters): boolean {
  if (f.difficulty?.length && !f.difficulty.includes(r.difficulty)) return false;
  if (f.vehicle?.length && !f.vehicle.includes(r.vehicle)) return false;
  if (f.minDistanceMi != null && r.distanceMi < f.minDistanceMi) return false;
  if (f.maxDistanceMi != null && r.distanceMi > f.maxDistanceMi) return false;
  const ascentFt = r.ascentM / FT;
  if (f.minAscentFt != null && ascentFt < f.minAscentFt) return false;
  if (f.maxAscentFt != null && ascentFt > f.maxAscentFt) return false;
  if (f.surface?.length && !(r.surface && f.surface.includes(r.surface))) return false;
  return true;
}

export async function listPublicRoutes(opts: {
  near: LngLat;
  radiusMi: number;
  filters?: ExploreFilters;
  page?: number;
  pageSize?: number;
}): Promise<{ items: ExploreRoute[]; total: number; page: number; pageCount: number }> {
  const { near, radiusMi, filters = {}, page = 0, pageSize = 12 } = opts;
  const { data, error } = await supabase
    .from('saved_routes')
    .select('*')
    .eq('is_public', true)
    .order('created_at', { ascending: false })
    .limit(ROW_CAP);
  if (error) throw error;

  const all = (data ?? [])
    .map((row: any) => toExplore(row, near))
    .filter((r: ExploreRoute) => r.distanceFromCenterMi <= radiusMi)
    .filter((r: ExploreRoute) => passes(r, filters))
    .sort((a: ExploreRoute, b: ExploreRoute) => a.distanceFromCenterMi - b.distanceFromCenterMi);

  const total = all.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = page * pageSize;
  return { items: all.slice(start, start + pageSize), total, page, pageCount };
}

export async function listCollectionsNearby(near: LngLat): Promise<Collection[]> {
  const { data, error } = await supabase.from('collections').select('*');
  if (error) throw error;
  return (data ?? [])
    .map((c: any) => ({
      id: c.id,
      title: c.title,
      subtitle: c.subtitle,
      coverUrl: c.cover_url,
      centerLat: c.center_lat,
      centerLng: c.center_lng,
    }))
    .sort((a: Collection, b: Collection) => {
      const da =
        a.centerLat != null ? haversineMi(near, { lng: a.centerLng!, lat: a.centerLat }) : 1e9;
      const db =
        b.centerLat != null ? haversineMi(near, { lng: b.centerLng!, lat: b.centerLat }) : 1e9;
      return da - db;
    });
}
