// Thin Supabase Realtime + snapshot wrapper for Live Peloton.
// The live firehose uses broadcast (subscribed in the hook); this module owns
// the bounded snapshot table (latest position per rider) used for late-join,
// spectator, and reconnect backfill.
import { supabase } from '@/lib/supabase';
import type { LivePos } from '@/lib/peloton-core';

export type { LivePos };

type Row = { user_id: string; lng: number; lat: number; updated_at: string; ride_id?: string };
const toPos = (r: Row): LivePos => ({
  userId: r.user_id, lng: r.lng, lat: r.lat, updatedAt: Date.parse(r.updated_at),
});

export async function upsertSnapshot(
  rideId: string, userId: string,
  pos: { lng: number; lat: number; speedMps?: number | null; heading?: number | null },
): Promise<void> {
  const { error } = await supabase.from('live_ride_members').upsert(
    {
      ride_id: rideId, user_id: userId, lng: pos.lng, lat: pos.lat,
      speed_mps: pos.speedMps ?? null, heading: pos.heading ?? null,
      is_live: true, updated_at: new Date().toISOString(),
    },
    { onConflict: 'ride_id,user_id' },
  );
  if (error) throw error;
}

export async function readSnapshot(rideId: string): Promise<LivePos[]> {
  const { data, error } = await supabase
    .from('live_ride_members')
    .select('user_id,lng,lat,updated_at')
    .eq('ride_id', rideId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as Row[]).map(toPos);
}

export async function readSpectatorSnapshot(
  token: string,
): Promise<{ rideId: string | null; riders: LivePos[] }> {
  const { data, error } = await supabase.rpc('peloton_spectator_view', { p_token: token });
  if (error) throw error;
  const rows = data as Row[];
  return { rideId: rows[0]?.ride_id ?? null, riders: rows.map(toPos) };
}

export async function setLive(rideId: string, userId: string, isLive: boolean): Promise<void> {
  const { error } = await supabase
    .from('live_ride_members')
    .update({ is_live: isLive, updated_at: new Date().toISOString() })
    .eq('ride_id', rideId)
    .eq('user_id', userId);
  if (error) throw error;
}
