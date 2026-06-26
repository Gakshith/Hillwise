import { supabase } from '@/lib/supabase';
import type { Ride, RideMember, RouteSnapshot } from '@/lib/ride-types';
import type { Vehicle } from '@/lib/types';

type RideRow = {
  id: string; host_id: string; title: string; description: string | null; vehicle: string;
  start_at: string; end_at: string | null; meet_label: string; meet_lat: number; meet_lng: number;
  join_policy: string; visibility: string; capacity: number | null; status: string;
  route: RouteSnapshot | null; going_count: number; created_at: string;
};

function toRide(r: RideRow): Ride {
  return {
    id: r.id, hostId: r.host_id, title: r.title, description: r.description,
    vehicle: r.vehicle as Vehicle, startAt: r.start_at, endAt: r.end_at, meetLabel: r.meet_label,
    meetLat: r.meet_lat, meetLng: r.meet_lng, joinPolicy: r.join_policy as Ride['joinPolicy'],
    visibility: r.visibility as Ride['visibility'], capacity: r.capacity,
    status: r.status as Ride['status'], route: r.route, goingCount: r.going_count,
    createdAt: r.created_at,
  };
}

export type RideFilters = { vehicle?: Vehicle; fromDate?: string };

/** Upcoming, public rides for the discovery feed. RLS still applies. */
export async function listRides(filters: RideFilters = {}): Promise<Ride[]> {
  let q = supabase
    .from('rides')
    .select('*')
    .eq('status', 'open')
    .gte('start_at', filters.fromDate ?? new Date().toISOString())
    .eq('visibility', 'public')
    .order('start_at', { ascending: true })
    .limit(50);
  if (filters.vehicle) q = q.eq('vehicle', filters.vehicle);
  const { data, error } = await q;
  if (error) throw error;
  return (data as RideRow[]).map(toRide);
}

export async function getRide(id: string): Promise<Ride | null> {
  const { data, error } = await supabase.from('rides').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toRide(data as RideRow) : null;
}

/** Members joined with their profile (for the roster). */
export async function getRideMembers(rideId: string): Promise<RideMember[]> {
  const { data, error } = await supabase
    .from('ride_members')
    .select('id, ride_id, user_id, role, status, profiles(username, full_name, avatar_url)')
    .eq('ride_id', rideId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as any[]).map((m) => ({
    id: m.id, rideId: m.ride_id, userId: m.user_id, role: m.role, status: m.status,
    profile: m.profiles
      ? { username: m.profiles.username, fullName: m.profiles.full_name, avatarUrl: m.profiles.avatar_url }
      : undefined,
  }));
}

export type CreateRideInput = {
  title: string; description?: string; vehicle: Vehicle; startAt: string; endAt?: string | null;
  meetLabel: string; meetLat: number; meetLng: number;
  joinPolicy: Ride['joinPolicy']; visibility: Ride['visibility'];
  capacity: number | null; route: RouteSnapshot | null;
};

export async function createRide(hostId: string, input: CreateRideInput): Promise<string> {
  const { data, error } = await supabase
    .from('rides')
    .insert({
      host_id: hostId, title: input.title, description: input.description ?? null,
      vehicle: input.vehicle, start_at: input.startAt, end_at: input.endAt ?? null, meet_label: input.meetLabel,
      meet_lat: input.meetLat, meet_lng: input.meetLng, join_policy: input.joinPolicy,
      visibility: input.visibility, capacity: input.capacity, route: input.route as any,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function joinRide(rideId: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_ride', { p_ride_id: rideId });
  if (error) throw error;
  return data as string; // resulting member status
}

export async function leaveRide(rideId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_ride', { p_ride_id: rideId });
  if (error) throw error;
}

/** This user's membership status for a ride, or null. */
export async function myMembership(rideId: string, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('ride_members').select('status')
    .eq('ride_id', rideId).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? (data.status as string) : null;
}

// ---- Slice 1b: host controls + my rides --------------------------------------

export async function approveMember(rideId: string, userId: string): Promise<string> {
  const { data, error } = await supabase.rpc('approve_member', { p_ride_id: rideId, p_user_id: userId });
  if (error) throw error;
  return data as string;
}

export async function declineMember(rideId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_member', { p_ride_id: rideId, p_user_id: userId });
  if (error) throw error;
}

export async function removeMember(rideId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { p_ride_id: rideId, p_user_id: userId });
  if (error) throw error;
}

export async function cancelRide(rideId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_ride', { p_ride_id: rideId });
  if (error) throw error;
}

/** Rides the user is involved in (hosting or joined). The host is a 'going' member,
 *  so an active membership row covers hosted rides too. */
export async function listMyRides(userId: string): Promise<Ride[]> {
  const { data: rows, error: e1 } = await supabase
    .from('ride_members').select('ride_id')
    .eq('user_id', userId)
    .in('status', ['going', 'pending', 'waitlisted']);
  if (e1) throw e1;
  const ids = (rows ?? []).map((r) => r.ride_id as string);
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('rides').select('*').in('id', ids).order('start_at', { ascending: true });
  if (error) throw error;
  return (data as RideRow[]).map(toRide);
}
