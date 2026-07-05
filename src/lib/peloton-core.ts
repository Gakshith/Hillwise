// Pure peloton math: along-route projection, gaps, drop hysteresis, staleness.
// No external deps so jest can test it without mocking the supabase client.

export type LivePos = { userId: string; lng: number; lat: number; updatedAt: number };
export type RiderGap = { userId: string; alongM: number; gapM: number };
export type RiderStatus = 'live' | 'stale' | 'gone';

// ponytail: tuned for road cycling + GPS jitter; widen for trail/urban canyons.
export const DROP_ON_M = 500;
export const DROP_CLEAR_M = 350;
export const STALE_MS = 10_000;
export const GONE_MS = 60_000;

const R = 6_371_000; // earth radius m
function haversine(aLng: number, aLat: number, bLng: number, bLat: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Project a point onto the polyline; return cumulative distance to the nearest
// point and the perpendicular offset. Uses an equirectangular local approximation
// per segment — fine at ride scale.
export function projectOntoRoute(
  lng: number, lat: number, coords: [number, number][],
): { alongM: number; offRouteM: number } {
  let cum = 0, bestAlong = 0, bestOff = Infinity;
  const mPerDegLat = 111_320;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const mPerDegLng = mPerDegLat * Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    const ax = (x1 - x0) * mPerDegLng, ay = (y1 - y0) * mPerDegLat;
    const px = (lng - x0) * mPerDegLng, py = (lat - y0) * mPerDegLat;
    const len2 = ax * ax + ay * ay;
    if (len2 === 0) continue; // ponytail: skip zero-length (duplicate coord) segments
    const t = Math.max(0, Math.min(1, (px * ax + py * ay) / len2));
    const offx = px - t * ax, offy = py - t * ay;
    const off = Math.hypot(offx, offy);
    const segLen = Math.hypot(ax, ay);
    if (off < bestOff) { bestOff = off; bestAlong = cum + t * segLen; }
    cum += segLen;
  }
  return { alongM: bestAlong, offRouteM: bestOff };
}

export function computeGaps(
  riders: LivePos[], coords: [number, number][] | null,
): RiderGap[] {
  if (riders.length === 0) return [];
  if (coords && coords.length >= 2) {
    const withAlong = riders.map((r) => ({
      userId: r.userId, alongM: projectOntoRoute(r.lng, r.lat, coords).alongM,
    }));
    const frontAlong = Math.max(...withAlong.map((r) => r.alongM));
    return withAlong.map((r) => ({ ...r, gapM: frontAlong - r.alongM }));
  }
  // No route: pick the rider whose crow-distance sum to others is smallest as
  // "front" is overkill — use the north-most as a stable proxy, gap = crow dist.
  const front = riders.reduce((a, b) => (b.lat > a.lat ? b : a));
  return riders.map((r) => ({
    userId: r.userId, alongM: 0,
    gapM: haversine(front.lng, front.lat, r.lng, r.lat),
  }));
}

export function detectDrops(
  gaps: RiderGap[], prevDropped: string[],
): { dropped: string[]; events: { userId: string; gapM: number }[] } {
  const prev = new Set(prevDropped);
  const dropped: string[] = [];
  const events: { userId: string; gapM: number }[] = [];
  for (const g of gaps) {
    const wasDropped = prev.has(g.userId);
    const isDropped = wasDropped ? g.gapM > DROP_CLEAR_M : g.gapM > DROP_ON_M;
    if (isDropped) dropped.push(g.userId);
    if (isDropped && !wasDropped) events.push({ userId: g.userId, gapM: g.gapM });
  }
  return { dropped, events };
}

export function suggestRegroup(
  riders: LivePos[], coords: [number, number][] | null,
): { lng: number; lat: number } | null {
  if (riders.length === 0) return null;
  if (coords && coords.length >= 2) {
    const front = riders.reduce((a, b) =>
      projectOntoRoute(b.lng, b.lat, coords).alongM >
      projectOntoRoute(a.lng, a.lat, coords).alongM ? b : a);
    return { lng: front.lng, lat: front.lat };
  }
  const front = riders.reduce((a, b) => (b.lat > a.lat ? b : a));
  return { lng: front.lng, lat: front.lat };
}

export function staleness(updatedAt: number, now: number): RiderStatus {
  const age = now - updatedAt;
  if (age > GONE_MS) return 'gone';
  if (age > STALE_MS) return 'stale';
  return 'live';
}

/** "+0.8 km" / "+120 m" / "Front" — used for rider gap labels on the live map. */
export function formatGap(m: number): string {
  if (m === 0) return 'Front';
  if (m >= 1000) return `+${(m / 1000).toFixed(1)} km`;
  return `+${Math.round(m)} m`;
}
