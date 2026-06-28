// Hands a finished GPS track from follow-mode to the finish/save screen.
// Module singleton, same pattern as src/lib/active-route.ts.
import type { RecordedTrack } from '@/lib/ride-stats';
import type { Vehicle } from '@/lib/types';

let current: { track: RecordedTrack; vehicle: Vehicle } | null = null;

export function setRecordedRide(track: RecordedTrack, vehicle: Vehicle): void {
  current = { track, vehicle };
}

export function getRecordedRide(): { track: RecordedTrack; vehicle: Vehicle } | null {
  return current;
}

export function clearRecordedRide(): void {
  current = null;
}
