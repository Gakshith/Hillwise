// Region feed: public activities from other riders, nearest-start-first.
import type { CompletedRide } from '@/lib/activities';
import { haversineMeters } from '@/lib/geo-distance';
import { supabase } from '@/lib/supabase';
import type { LngLat } from '@/lib/types';

function startPoint(ride: CompletedRide): LngLat | null {
  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  return coords[0] ?? null;
}

export async function listRegionActivities(viewerId: string, origin: LngLat | null): Promise<CompletedRide[]> {
  const { data, error } = await supabase
    .from('completed_rides')
    .select('*')
    .eq('is_public', true)
    .neq('user_id', viewerId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const rides = (data ?? []) as CompletedRide[];
  if (!origin) return rides;
  return [...rides].sort((a, b) => {
    const da = startPoint(a) ? haversineMeters(origin, startPoint(a)!) : Infinity;
    const db = startPoint(b) ? haversineMeters(origin, startPoint(b)!) : Infinity;
    return da - db;
  });
}
