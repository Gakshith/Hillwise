import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';
import {
  computeGaps, detectDrops, staleness, suggestRegroup,
  type LivePos, type RiderGap,
} from '@/lib/peloton-core';
import { readSnapshot, setLive, upsertSnapshot } from '@/lib/peloton-channel';

const BROADCAST_MS = 2000;
const SNAPSHOT_MS = 5000; // ponytail: throttle DB writes; broadcast carries the firehose.

/** Pure: keep the newer of snapshot/broadcast per rider, drop those gone. */
export function mergeLive(snapshot: LivePos[], broadcast: LivePos[], now: number): LivePos[] {
  const byId = new Map<string, LivePos>();
  for (const p of [...snapshot, ...broadcast]) {
    const cur = byId.get(p.userId);
    if (!cur || p.updatedAt > cur.updatedAt) byId.set(p.userId, p);
  }
  return [...byId.values()].filter((p) => staleness(p.updatedAt, now) !== 'gone');
}

export function usePeloton(rideId: string, userId: string, route: [number, number][] | null): {
  riders: LivePos[]; gaps: RiderGap[]; drops: string[]; regroup: { lng: number; lat: number } | null;
} {
  const [riders, setRiders] = useState<LivePos[]>([]);
  const droppedRef = useRef<string[]>([]);
  const [drops, setDrops] = useState<string[]>([]);
  const broadcastRef = useRef<Map<string, LivePos>>(new Map());

  useEffect(() => {
    let active = true;
    let locSub: Location.LocationSubscription | undefined;
    let lastSnapshot = 0;
    const channel = supabase.channel(`peloton:${rideId}`, { config: { broadcast: { self: false } } });

    channel.on('broadcast', { event: 'pos' }, ({ payload }: { payload: LivePos }) => {
      broadcastRef.current.set(payload.userId, payload);
    });
    channel.subscribe();

    const refresh = async () => {
      if (!active) return;
      const snap = await readSnapshot(rideId).catch(() => [] as LivePos[]);
      const merged = mergeLive(snap, [...broadcastRef.current.values()], Date.now());
      setRiders(merged);
      const gaps = computeGaps(merged, route);
      const d = detectDrops(gaps, droppedRef.current);
      droppedRef.current = d.dropped;
      setDrops(d.dropped);
    };
    const poll = setInterval(refresh, BROADCAST_MS);

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return; // view-only
      locSub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (loc) => {
          const p: LivePos = {
            userId, lng: loc.coords.longitude, lat: loc.coords.latitude, updatedAt: Date.now(),
          };
          channel.send({ type: 'broadcast', event: 'pos', payload: p });
          if (Date.now() - lastSnapshot > SNAPSHOT_MS) {
            lastSnapshot = Date.now();
            void upsertSnapshot(rideId, userId, {
              lng: p.lng, lat: p.lat, speedMps: loc.coords.speed, heading: loc.coords.heading,
            });
          }
        },
      );
    })();

    return () => {
      active = false;
      clearInterval(poll);
      locSub?.remove();
      void setLive(rideId, userId, false);
      void supabase.removeChannel(channel);
    };
  }, [rideId, userId, route]);

  return { riders, gaps: computeGaps(riders, route), drops, regroup: suggestRegroup(riders, route) };
}
