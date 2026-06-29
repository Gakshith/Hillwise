// Segments data access: create a segment from a ride, list, leaderboard, and
// record efforts from a freshly recorded (timed) track.
import { matchEffort, type SegmentBounds, type TimedPoint } from '@/lib/segments-core';
import { supabase } from '@/lib/supabase';

export type Segment = {
  id: string;
  name: string;
  distanceM: number;
  ascentM: number;
  startLng: number;
  startLat: number;
  endLng: number;
  endLat: number;
};

export type SegmentLeaderRow = {
  userId: string;
  bestS: number;
  name: string | null;
  avatarUrl: string | null;
};

function mapSegment(r: any): Segment {
  return {
    id: r.id,
    name: r.name,
    distanceM: r.distance_m,
    ascentM: r.ascent_m,
    startLng: r.start_lng,
    startLat: r.start_lat,
    endLng: r.end_lng,
    endLat: r.end_lat,
  };
}

export async function listSegments(): Promise<Segment[]> {
  const { data, error } = await supabase.from('segments').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapSegment);
}

export async function getSegment(id: string): Promise<Segment | null> {
  const { data, error } = await supabase.from('segments').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapSegment(data) : null;
}

export async function getSegmentLeaderboard(id: string): Promise<SegmentLeaderRow[]> {
  const { data, error } = await supabase.rpc('segment_leaderboard', { p_segment: id });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    userId: r.user_id,
    bestS: r.best_s,
    name: r.full_name,
    avatarUrl: r.avatar_url,
  }));
}

/**
 * Turn a completed ride into a segment (whole-track for v1), seeding the
 * creator's effort with the ride's own time. Returns the new segment id.
 */
export async function createSegmentFromRide(
  userId: string,
  name: string,
  ride: { id: string; distanceM: number; ascentM: number; durationS: number; points: { lng: number; lat: number }[] },
): Promise<string> {
  const pts = ride.points;
  if (pts.length < 2) throw new Error('Ride is too short to make a segment.');
  const a = pts[0];
  const b = pts[pts.length - 1];

  const { data, error } = await supabase
    .from('segments')
    .insert({
      name,
      created_by: userId,
      distance_m: ride.distanceM,
      ascent_m: ride.ascentM,
      points: pts,
      start_lng: a.lng,
      start_lat: a.lat,
      end_lng: b.lng,
      end_lat: b.lat,
    })
    .select('id')
    .single();
  if (error) throw error;
  const segmentId = (data as { id: string }).id;

  await supabase.from('segment_efforts').insert({
    segment_id: segmentId,
    user_id: userId,
    completed_ride_id: ride.id,
    elapsed_s: Math.round(ride.durationS),
  });
  return segmentId;
}

/**
 * Match a freshly recorded (timed) track against every segment and record any
 * efforts. Called at activity-save time, the only point timestamps are available.
 */
export async function recordSegmentEfforts(
  userId: string,
  completedRideId: string,
  track: TimedPoint[],
): Promise<number> {
  const { data: segments } = await supabase
    .from('segments')
    .select('id, start_lng, start_lat, end_lng, end_lat');
  if (!segments || segments.length === 0) return 0;

  const efforts: { segment_id: string; user_id: string; completed_ride_id: string; elapsed_s: number }[] = [];
  for (const s of segments as any[]) {
    const bounds: SegmentBounds = {
      startLng: s.start_lng,
      startLat: s.start_lat,
      endLng: s.end_lng,
      endLat: s.end_lat,
    };
    const elapsed = matchEffort(track, bounds);
    if (elapsed != null) {
      efforts.push({ segment_id: s.id, user_id: userId, completed_ride_id: completedRideId, elapsed_s: elapsed });
    }
  }
  if (efforts.length === 0) return 0;
  // Ignore conflicts (a segment created from this same ride already has an effort).
  await supabase.from('segment_efforts').upsert(efforts, { onConflict: 'segment_id,completed_ride_id', ignoreDuplicates: true });
  return efforts.length;
}
