// Public invite teaser client — wraps the anon-safe ride_invite_view RPC.
import { supabase } from '@/lib/supabase';

export type InviteRide = {
  title: string; startAt: string; endAt: string | null; meetLabel: string;
  vehicle: string; status: string; goingCount: number; capacity: number | null;
  hostName: string; hostAvatar: string | null;
  distanceM: number | null; ascentM: number | null;
};

type Row = {
  title: string; start_at: string; end_at: string | null; meet_label: string;
  vehicle: string; status: string; going_count: number; capacity: number | null;
  host_name: string; host_avatar: string | null;
  distance_m: number | null; ascent_m: number | null;
};

export async function getInviteRide(rideId: string): Promise<InviteRide | null> {
  const { data, error } = await supabase.rpc('ride_invite_view', { p_ride: rideId });
  if (error) throw error;
  const r = (data as Row[])[0];
  if (!r) return null;
  return {
    title: r.title, startAt: r.start_at, endAt: r.end_at, meetLabel: r.meet_label,
    vehicle: r.vehicle, status: r.status, goingCount: r.going_count, capacity: r.capacity,
    hostName: r.host_name, hostAvatar: r.host_avatar,
    distanceM: r.distance_m, ascentM: r.ascent_m,
  };
}
