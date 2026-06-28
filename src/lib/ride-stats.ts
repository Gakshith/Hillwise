// Pure ride statistics from a recorded GPS track. No I/O.
import { haversineMeters } from '@/lib/geo-distance';

export type TrackPoint = { lng: number; lat: number; alt: number | null; t: number };
export type RecordedTrack = { points: TrackPoint[] };
export type RideStats = {
  distanceM: number;
  durationS: number;
  avgSpeedMps: number;
  ascentM: number;
  descentM: number;
};

// GPS altitude is noisy; only count elevation deltas at least this many meters.
export const ASCENT_NOISE_M = 1;

export function rideStats(track: RecordedTrack): RideStats {
  const pts = track.points;
  if (pts.length < 2) {
    return { distanceM: 0, durationS: 0, avgSpeedMps: 0, ascentM: 0, descentM: 0 };
  }

  let distanceM = 0;
  for (let i = 1; i < pts.length; i++) {
    distanceM += haversineMeters(pts[i - 1], pts[i]);
  }

  const durationS = Math.max(0, (pts[pts.length - 1].t - pts[0].t) / 1000);
  const avgSpeedMps = durationS > 0 ? distanceM / durationS : 0;

  let ascentM = 0;
  let descentM = 0;
  let lastAlt: number | null = null;
  for (const p of pts) {
    if (p.alt == null) continue;
    if (lastAlt != null) {
      const d = p.alt - lastAlt;
      if (d >= ASCENT_NOISE_M) ascentM += d;
      else if (d <= -ASCENT_NOISE_M) descentM += -d;
    }
    lastAlt = p.alt;
  }

  return { distanceM, durationS, avgSpeedMps, ascentM, descentM };
}
