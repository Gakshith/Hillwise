// Pure segment matching: did a recorded ride traverse a segment, and how long
// did it take? Start/end proximity matching (the pragmatic GPS approach), no I/O.
import { haversineMeters } from '@/lib/geo-distance';

export type TimedPoint = { lng: number; lat: number; t: number }; // t in ms
export type SegmentBounds = { startLng: number; startLat: number; endLng: number; endLat: number };

// How close (meters) a track point must pass to a segment endpoint to count.
export const MATCH_RADIUS_M = 35;

/**
 * Elapsed seconds for the first traversal of the segment, or null if the ride
 * doesn't enter the start zone and later reach the end zone.
 */
export function matchEffort(
  track: TimedPoint[],
  seg: SegmentBounds,
  radiusM: number = MATCH_RADIUS_M,
): number | null {
  const start = { lng: seg.startLng, lat: seg.startLat };
  const end = { lng: seg.endLng, lat: seg.endLat };

  let startIdx = -1;
  for (let i = 0; i < track.length; i++) {
    if (haversineMeters(track[i], start) <= radiusM) {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0) return null;

  for (let j = startIdx + 1; j < track.length; j++) {
    if (haversineMeters(track[j], end) <= radiusM) {
      return Math.max(0, Math.round((track[j].t - track[startIdx].t) / 1000));
    }
  }
  return null;
}

/** Segment time: "m:ss" under an hour, "h:mm:ss" over. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
