// Spectator track view: read-only live map, no auth required.
// Loads initial rider positions from the spectator snapshot (via RPC),
// then subscribes read-only to the broadcast channel for live updates.
// Polls readSpectatorSnapshot every 5s as a backfill.
// Renders empty once the session ends and the token returns no rows.

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { readSpectatorSnapshot } from '@/lib/peloton-channel';
import { mergeLive } from '@/hooks/use-peloton';
import type { LivePos } from '@/lib/peloton-core';
import { staleness, formatGap, computeGaps } from '@/lib/peloton-core';
import { MAPBOX_TOKEN } from '@/lib/mapbox';

let mapboxgl: typeof import('mapbox-gl') | null = null;
if (Platform.OS === 'web') {
  // ponytail: dynamic require keeps mapbox-gl out of the native bundle
  mapboxgl = require('mapbox-gl') as typeof import('mapbox-gl');
  require('mapbox-gl/dist/mapbox-gl.css');
}

export default function SpectatorScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [riders, setRiders] = useState<LivePos[]>([]);
  const [rideId, setRideId] = useState<string | null>(null);
  const broadcastRef = useRef<Map<string, LivePos>>(new Map());
  const snapRef = useRef<LivePos[]>([]); // last snapshot; re-merged with broadcasts every 2s

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function load() {
      const { rideId: rid, riders: snap } = await readSpectatorSnapshot(token).catch(() => ({ rideId: null, riders: [] as LivePos[] }));
      if (!active) return;
      setRideId(rid);
      snapRef.current = snap;
      const merged = mergeLive(snap, [...broadcastRef.current.values()], Date.now());
      setRiders(merged);

      if (rid) {
        // Subscribe read-only to broadcast channel.
        const ch = supabase.channel(`peloton:${rid}`, { config: { broadcast: { self: false } } });
        ch.on('broadcast', { event: 'pos' }, ({ payload }: { payload: LivePos }) => {
          broadcastRef.current.set(payload.userId, payload);
        });
        ch.subscribe();
        return () => { void supabase.removeChannel(ch); };
      }
      return undefined;
    }

    const cleanup = load();

    // Poll every 5s as backfill / stale refresh.
    const poll = setInterval(async () => {
      if (!active) return;
      const { rideId: rid, riders: snap } = await readSpectatorSnapshot(token).catch(() => ({ rideId: null, riders: [] as LivePos[] }));
      if (!active) return; // unmounted while awaiting
      setRideId(rid);
      snapRef.current = snap;
      const merged = mergeLive(snap, [...broadcastRef.current.values()], Date.now());
      setRiders(merged);
    }, 5000);

    return () => {
      active = false;
      clearInterval(poll);
      cleanup?.then((fn) => fn?.());
    };
  }, [token]);

  // Every 2s: re-merge snapshot + received broadcasts so live ticks render,
  // and staleness display refreshes.
  useEffect(() => {
    const t = setInterval(
      () => setRiders(mergeLive(snapRef.current, [...broadcastRef.current.values()], Date.now())),
      2000,
    );
    return () => clearInterval(t);
  }, []);

  // Web map.
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());

  useEffect(() => {
    if (Platform.OS !== 'web' || !mapboxgl || !containerRef.current || mapRef.current) return;
    (mapboxgl as any).accessToken = MAPBOX_TOKEN;
    mapRef.current = new (mapboxgl as any).Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: [-122.4194, 37.7749],
      zoom: 12,
    });
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Update markers on the web map.
  useEffect(() => {
    if (Platform.OS !== 'web' || !mapRef.current || !mapboxgl) return;
    const now = Date.now();
    const gaps = computeGaps(riders, null);
    const seen = new Set<string>();

    for (const rider of riders) {
      seen.add(rider.userId);
      const status = staleness(rider.updatedAt, now);
      if (status === 'gone') continue;
      const gap = gaps.find((g) => g.userId === rider.userId);
      const label = gap ? formatGap(gap.gapM) : '';
      const opacity = status === 'stale' ? 0.5 : 1;

      const existing = markersRef.current.get(rider.userId);
      if (existing) {
        existing.setLngLat([rider.lng, rider.lat]);
        const el: HTMLDivElement = existing.getElement();
        el.style.opacity = String(opacity);
        const lbl = el.querySelector('.gap-label') as HTMLElement | null;
        if (lbl) lbl.textContent = label;
      } else {
        const el = document.createElement('div');
        el.style.cssText = `width:28px;height:28px;border-radius:50%;background:#2563EB;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);opacity:${opacity};display:flex;align-items:center;justify-content:center;position:relative;`;
        const dot = document.createElement('div');
        dot.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#fff;';
        const lbl = document.createElement('div');
        lbl.className = 'gap-label';
        lbl.textContent = label;
        lbl.style.cssText = 'position:absolute;top:32px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.65);color:#fff;font-size:11px;white-space:nowrap;padding:2px 6px;border-radius:8px;pointer-events:none;';
        el.appendChild(dot);
        el.appendChild(lbl);
        const marker = new (mapboxgl as any).Marker({ element: el }).setLngLat([rider.lng, rider.lat]).addTo(mapRef.current);
        markersRef.current.set(rider.userId, marker);
      }
    }

    for (const [uid, marker] of markersRef.current) {
      if (!seen.has(uid)) { marker.remove(); markersRef.current.delete(uid); }
    }
  }, [riders]);

  if (Platform.OS !== 'web') {
    return (
      <View style={styles.center}>
        <Text style={styles.brand}>HILLWISE</Text>
        <Text style={styles.sub}>Spectator view — open in a web browser</Text>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <div ref={containerRef as React.RefObject<HTMLDivElement>} style={{ position: 'absolute', inset: 0 }} />

      {/* Header overlay */}
      <View style={styles.header}>
        <Text style={styles.brand}>HILLWISE</Text>
        <Text style={styles.sub}>Live Peloton — spectator view</Text>
      </View>

      {riders.length === 0 && (
        <View style={styles.emptyOverlay}>
          <Text style={styles.emptyText}>
            {rideId ? 'Waiting for riders…' : 'Ride has ended or link is invalid.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, position: 'relative' } as any,
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  brand: { fontSize: 18, fontWeight: '900', letterSpacing: 4, color: '#16A34A' },
  sub: { fontSize: 14, color: '#555' },
  header: {
    position: 'absolute' as any,
    top: 16,
    left: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 10,
    gap: 2,
  },
  emptyOverlay: {
    position: 'absolute' as any,
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.75)',
    zIndex: 5,
  },
  emptyText: { fontSize: 16, color: '#555', fontWeight: '600' },
});
