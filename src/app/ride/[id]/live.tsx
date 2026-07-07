// Live Peloton map: full-bleed map with one dot per rider, gap labels, drop banner,
// No-Drop toggle (host), regroup pin, and Share track button.
// Web: mapbox-gl interactive overlay (live.web.tsx is not split — Platform.select handles it inline).
// Native: static map placeholder until EAS dev build lands.

import * as Linking from 'expo-linking';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, Pressable, Share, Alert } from 'react-native';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { usePeloton } from '@/hooks/use-peloton';
import { formatGap, staleness, suggestRegroup } from '@/lib/peloton-core';
import { isMapboxConfigured, MAPBOX_TOKEN } from '@/lib/mapbox';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useQuery } from '@tanstack/react-query';
import { getRide, getRideMembers } from '@/lib/rides';

// Web-only: mapbox-gl is not available in native bundles.
// Loaded dynamically so the native bundle never tries to require it.
let mapboxgl: typeof import('mapbox-gl') | null = null;
if (Platform.OS === 'web') {
  // ponytail: dynamic require keeps mapbox-gl out of the native bundle
  mapboxgl = require('mapbox-gl') as typeof import('mapbox-gl');
}

type LiveSession = {
  spectator_token: string;
  started_by: string;
  no_drop: boolean;
  regroup_lng: number | null;
  regroup_lat: number | null;
};

function notify(msg: string) {
  if (Platform.OS === 'web') window.alert(msg);
  else Alert.alert('', msg);
}

/** Copy text to clipboard, web-only. */
async function copyToClipboard(text: string) {
  try {
    await (navigator as any).clipboard.writeText(text);
    notify(`Link copied:\n${text}`);
  } catch {
    notify(text);
  }
}

export default function LiveScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';

  const { data: ride } = useQuery({
    queryKey: ['ride', id],
    queryFn: () => getRide(id),
    enabled: !!id,
  });
  const { data: members } = useQuery({
    queryKey: ['ride', id, 'members'],
    queryFn: () => getRideMembers(id),
    enabled: !!id,
  });

  const coords = (ride?.route?.coordinates?.map((c) => [c.lng, c.lat] as [number, number])) ?? null;
  const { riders, gaps, drops } = usePeloton(id, userId, coords);

  // Live session row (spectator token, no_drop, regroup pin).
  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);
  const isHost = !!session && ride?.hostId === session.user.id;

  useEffect(() => {
    if (!id) return;
    // Upsert session row (idempotent; RLS guards started_by = auth.uid()).
    supabase
      .from('live_ride_sessions')
      .upsert({ ride_id: id, started_by: userId }, { onConflict: 'ride_id' })
      .then(() => {
        // Read back to get the token.
        supabase
          .from('live_ride_sessions')
          .select('spectator_token,started_by,no_drop,regroup_lng,regroup_lat')
          .eq('ride_id', id)
          .single()
          .then(({ data }) => { if (data) setLiveSession(data as LiveSession); });
      });

    // Subscribe to session row changes for no_drop / regroup updates.
    const ch = supabase
      .channel(`session-row:${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_ride_sessions', filter: `ride_id=eq.${id}` },
        (payload) => { setLiveSession(payload.new as LiveSession); })
      .subscribe();

    return () => { void supabase.removeChannel(ch); };
  }, [id, userId]);

  // Resolve member names for drop banner.
  const memberMap = new Map<string, string>();
  for (const m of members ?? []) {
    memberMap.set(m.userId, m.profile?.fullName || m.profile?.username || 'A rider');
  }

  async function handleNoDrop(val: boolean) {
    if (!id) return;
    await supabase.from('live_ride_sessions').update({ no_drop: val }).eq('ride_id', id);
  }

  async function handleSetRegroup() {
    if (!id || !riders.length) return;
    // Core picks the along-route front rider when a route exists (north-most otherwise).
    const spot = suggestRegroup(riders, coords);
    if (!spot) return;
    await supabase.from('live_ride_sessions').update({ regroup_lng: spot.lng, regroup_lat: spot.lat }).eq('ride_id', id);
  }

  async function handleEndRide() {
    if (!id) return;
    const end = async () => {
      // Kills the spectator token (RPC gates on ended_at is null) and closes the session.
      await supabase.from('live_ride_sessions').update({ ended_at: new Date().toISOString() }).eq('ride_id', id);
      router.back();
    };
    if (Platform.OS === 'web') {
      if (window.confirm('End the live session? The spectator link will stop working.')) void end();
    } else {
      Alert.alert('End live session?', 'The spectator link will stop working.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'End', style: 'destructive', onPress: () => void end() },
      ]);
    }
  }

  async function handleClearRegroup() {
    if (!id) return;
    await supabase.from('live_ride_sessions').update({ regroup_lng: null, regroup_lat: null }).eq('ride_id', id);
  }

  async function handleShareTrack() {
    if (!liveSession) return;
    const token = liveSession.spectator_token;
    if (Platform.OS === 'web') {
      const url = `${window.location.origin}/watch/${token}`;
      const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
      if (nav?.share) {
        await nav.share({ title: 'Track us live', url }).catch(() => {});
      } else {
        await copyToClipboard(url);
      }
    } else {
      // Native: same pattern as ride-actions — createURL resolves per platform/build.
      const url = Linking.createURL(`/watch/${token}`);
      await Share.share({ message: `Track us live: ${url}`, url });
    }
  }

  // Web-only: mapbox-gl map with rider dots.
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const regroupMarkerRef = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !mapboxgl || !containerRef.current || mapRef.current) return;
    (mapboxgl as any).accessToken = MAPBOX_TOKEN;
    const center: [number, number] = coords?.[0] ?? [-122.4194, 37.7749];
    mapRef.current = new (mapboxgl as any).Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center,
      zoom: 13,
    });
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update rider markers on the web map.
  useEffect(() => {
    if (Platform.OS !== 'web' || !mapRef.current || !mapboxgl) return;
    const map = mapRef.current;
    const now = Date.now();
    const seen = new Set<string>();

    for (const rider of riders) {
      seen.add(rider.userId);
      const status = staleness(rider.updatedAt, now);
      if (status === 'gone') continue;
      const gap = gaps.find((g) => g.userId === rider.userId);
      const label = gap ? formatGap(gap.gapM) : '';
      const opacity = status === 'stale' ? 0.5 : 1;
      const isMe = rider.userId === userId;
      const color = isMe ? '#16A34A' : '#2563EB';

      const existing = markersRef.current.get(rider.userId);
      if (existing) {
        existing.setLngLat([rider.lng, rider.lat]);
        const el: HTMLDivElement = existing.getElement();
        el.style.opacity = String(opacity);
        const lbl = el.querySelector('.gap-label') as HTMLElement | null;
        if (lbl) lbl.textContent = label;
      } else {
        const el = document.createElement('div');
        el.style.cssText = `width:28px;height:28px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);opacity:${opacity};display:flex;align-items:center;justify-content:center;flex-direction:column;position:relative;`;
        const dot = document.createElement('div');
        dot.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#fff;';
        const lbl = document.createElement('div');
        lbl.className = 'gap-label';
        lbl.textContent = label;
        lbl.style.cssText = 'position:absolute;top:32px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.65);color:#fff;font-size:11px;white-space:nowrap;padding:2px 6px;border-radius:8px;pointer-events:none;';
        el.appendChild(dot);
        el.appendChild(lbl);
        const marker = new (mapboxgl as any).Marker({ element: el }).setLngLat([rider.lng, rider.lat]).addTo(map);
        markersRef.current.set(rider.userId, marker);
      }
    }

    // Remove markers for riders no longer present.
    for (const [uid, marker] of markersRef.current) {
      if (!seen.has(uid)) { marker.remove(); markersRef.current.delete(uid); }
    }
  }, [riders, gaps, userId]);

  // Regroup pin on web map.
  useEffect(() => {
    if (Platform.OS !== 'web' || !mapRef.current || !mapboxgl) return;
    const { regroup_lng, regroup_lat } = liveSession ?? {};
    if (regroup_lng != null && regroup_lat != null) {
      if (regroupMarkerRef.current) {
        regroupMarkerRef.current.setLngLat([regroup_lng, regroup_lat]);
      } else {
        const el = document.createElement('div');
        el.textContent = '🔄';
        el.style.cssText = 'font-size:24px;cursor:default;';
        regroupMarkerRef.current = new (mapboxgl as any).Marker({ element: el }).setLngLat([regroup_lng, regroup_lat]).addTo(mapRef.current);
      }
    } else if (regroupMarkerRef.current) {
      regroupMarkerRef.current.remove();
      regroupMarkerRef.current = null;
    }
  }, [liveSession]);

  const dropNames = drops.map((uid) => memberMap.get(uid) ?? uid);
  const noDrop = liveSession?.no_drop ?? false;

  // Native: static placeholder.
  if (Platform.OS !== 'web') {
    return (
      <View style={styles.fill}>
        <View style={[styles.fill, { backgroundColor: colors.backgroundSelected, alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ fontSize: 16, color: colors.text }}>Live map — available on web / EAS build</Text>
          <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 8 }}>{riders.length} rider(s) connected</Text>
        </View>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
      </View>
    );
  }

  // Web: full-bleed mapbox-gl map.
  return (
    <View style={styles.fill}>
      {/* Map container (web div via ref) */}
      <div ref={containerRef as React.RefObject<HTMLDivElement>} style={{ position: 'absolute', inset: 0 }} />

      {/* Drop banner */}
      {dropNames.length > 0 && (
        <View style={styles.dropBanner}>
          <Text style={styles.dropText}>
            Dropped: {dropNames.map((n, i) => {
              const g = drops[i] ? gaps.find((x) => x.userId === drops[i]) : null;
              return g ? `${n} · ${formatGap(g.gapM)}` : n;
            }).join(' · ')}
          </Text>
        </View>
      )}

      {/* No-Drop hint (all riders see when active + someone dropped) */}
      {noDrop && dropNames.length > 0 && (
        <View style={styles.noDropHint}>
          <Text style={styles.noDropText}>No-Drop: ease up — riders behind</Text>
        </View>
      )}

      {/* Host controls */}
      {isHost && (
        <View style={styles.hostControls}>
          <Pressable style={[styles.pill, noDrop && styles.pillActive]} onPress={() => handleNoDrop(!noDrop)}>
            <Text style={[styles.pillText, noDrop && styles.pillTextActive]}>No-Drop {noDrop ? 'ON' : 'OFF'}</Text>
          </Pressable>
          {liveSession?.regroup_lng == null ? (
            <Pressable style={styles.pill} onPress={handleSetRegroup}>
              <Text style={styles.pillText}>Set regroup here</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.pill} onPress={handleClearRegroup}>
              <Text style={styles.pillText}>Clear regroup</Text>
            </Pressable>
          )}
          <Pressable style={styles.pill} onPress={handleEndRide}>
            <Text style={[styles.pillText, { color: colors.danger }]}>End live</Text>
          </Pressable>
        </View>
      )}

      {/* Share track + back */}
      <View style={styles.topRight}>
        <Pressable style={styles.pill} onPress={handleShareTrack}>
          <Text style={styles.pillText}>Share track</Text>
        </Pressable>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, position: 'relative' } as any,
  dropBanner: {
    position: 'absolute' as any,
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.light.danger, // ponytail: static danger red; dark-mode readers still see it against white text on the map overlay
    paddingVertical: 10,
    paddingHorizontal: 16,
    zIndex: 10,
  },
  dropText: { color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  noDropHint: {
    position: 'absolute' as any,
    top: 44,
    left: 0,
    right: 0,
    backgroundColor: '#F59E0B',
    paddingVertical: 8,
    paddingHorizontal: 16,
    zIndex: 10,
  },
  noDropText: { color: '#fff', fontWeight: '600', fontSize: 13, textAlign: 'center' },
  hostControls: {
    position: 'absolute' as any,
    bottom: 24,
    left: 16,
    flexDirection: 'row' as any,
    gap: 8,
    zIndex: 10,
  },
  topRight: {
    position: 'absolute' as any,
    top: 16,
    right: 16,
    flexDirection: 'row' as any,
    gap: 8,
    alignItems: 'center',
    zIndex: 10,
  },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(0,0,0,.25)',
  } as any,
  pillActive: { backgroundColor: '#16A34A' },
  pillText: { fontSize: 13, fontWeight: '700', color: '#222' },
  pillTextActive: { color: '#fff' },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(0,0,0,.25)',
  } as any,
  backText: { fontSize: 16, fontWeight: '700', color: '#222' },
});
