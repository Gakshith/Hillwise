// Pure derivations for a ride's display state.
import type { JoinPolicy, MemberStatus, Ride, RideDisplayState } from '@/lib/ride-types';

export function deriveRideState(ride: Ride, now: Date): RideDisplayState {
  if (ride.status === 'cancelled') return 'cancelled';
  if (ride.status === 'completed' || new Date(ride.startAt) <= now) return 'completed';
  if (ride.capacity !== null && ride.goingCount >= ride.capacity) return 'full';
  return 'upcoming';
}

/** Remaining 'going' spots, or null when uncapped. Never negative. */
export function spotsLeft(ride: Ride): number | null {
  if (ride.capacity === null) return null;
  return Math.max(0, ride.capacity - ride.goingCount);
}

/** Predicts the join_ride RPC result so the UI can update optimistically. */
export function joinOutcome(
  policy: JoinPolicy,
  capacity: number | null,
  goingCount: number,
): 'going' | 'waitlisted' | 'pending' {
  if (policy === 'approval') return 'pending';
  if (capacity === null || goingCount < capacity) return 'going';
  return 'waitlisted';
}

const ACTIVE: MemberStatus[] = ['going', 'pending', 'waitlisted'];

export function canJoin(ride: Ride, membership: MemberStatus | null, now: Date): boolean {
  if (membership && ACTIVE.includes(membership)) return false;
  const state = deriveRideState(ride, now);
  return state === 'upcoming' || state === 'full'; // full => waitlist still allowed
}

/** Human-readable local date + time, e.g. "Sat, Jun 27, 2026, 8:30 AM". */
export function formatStartAt(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "8:30 AM" or "8:30 AM – 11:00 AM" when an end time is set. */
export function formatTimeRange(startISO: string, endISO: string | null): string {
  const start = formatTime(startISO);
  return endISO ? `${start} – ${formatTime(endISO)}` : start;
}

/** Compose start/end ISO timestamps from a date + time strings (same day). Pure. */
export function composeRideTimes(
  dateStr: string,
  startStr: string,
  endStr: string,
  now: Date,
): { startAt: string; endAt: string | null } | { error: string } {
  if (!dateStr || !startStr) return { error: 'Pick a date and a start time.' };
  const start = new Date(`${dateStr}T${startStr}`);
  if (Number.isNaN(start.getTime())) return { error: 'Invalid date or start time.' };
  if (start.getTime() <= now.getTime()) return { error: 'Start must be in the future.' };
  let endAt: string | null = null;
  if (endStr) {
    const end = new Date(`${dateStr}T${endStr}`);
    if (Number.isNaN(end.getTime())) return { error: 'Invalid end time.' };
    if (end.getTime() <= start.getTime()) return { error: 'End must be after start.' };
    endAt = end.toISOString();
  }
  return { startAt: start.toISOString(), endAt };
}
