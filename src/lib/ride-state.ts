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
