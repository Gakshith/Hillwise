import { canJoin, deriveRideState, formatStartAt, joinOutcome, spotsLeft } from '@/lib/ride-state';
import type { MemberStatus, Ride } from '@/lib/ride-types';

const base: Ride = {
  id: 'r1', hostId: 'h', title: 'Morning hills', description: null, vehicle: 'bike',
  startAt: '2999-01-01T08:00:00Z', endAt: null, meetLabel: 'Ferry Building', meetLat: 37.79, meetLng: -122.39,
  joinPolicy: 'open', visibility: 'public', capacity: 5, status: 'open', route: null,
  goingCount: 2, createdAt: '2026-06-01T00:00:00Z',
};
const NOW = new Date('2026-06-24T00:00:00Z');

describe('deriveRideState', () => {
  it('upcoming when open, future, room left', () => {
    expect(deriveRideState(base, NOW)).toBe('upcoming');
  });
  it('full when going_count >= capacity', () => {
    expect(deriveRideState({ ...base, goingCount: 5 }, NOW)).toBe('full');
  });
  it('cancelled status wins', () => {
    expect(deriveRideState({ ...base, status: 'cancelled' }, NOW)).toBe('cancelled');
  });
  it('completed when start time has passed', () => {
    expect(deriveRideState({ ...base, startAt: '2026-06-23T08:00:00Z' }, NOW)).toBe('completed');
  });
});

describe('spotsLeft', () => {
  it('returns remaining spots when capped', () => {
    expect(spotsLeft(base)).toBe(3);
  });
  it('returns null when uncapped', () => {
    expect(spotsLeft({ ...base, capacity: null })).toBeNull();
  });
});

describe('joinOutcome (mirrors the join_ride RPC for optimistic UI)', () => {
  it('pending under approval policy regardless of room', () => {
    expect(joinOutcome('approval', 5, 1)).toBe('pending');
  });
  it('going when open and room remains', () => {
    expect(joinOutcome('open', 5, 4)).toBe('going');
  });
  it('going when open and uncapped', () => {
    expect(joinOutcome('open', null, 999)).toBe('going');
  });
  it('waitlisted when open and full', () => {
    expect(joinOutcome('open', 5, 5)).toBe('waitlisted');
  });
});

describe('canJoin', () => {
  it('false when already going/pending/waitlisted', () => {
    (['going', 'pending', 'waitlisted'] as MemberStatus[]).forEach((s) =>
      expect(canJoin({ ...base, status: 'open' }, s, NOW)).toBe(false));
  });
  it('false when ride not upcoming/full', () => {
    expect(canJoin({ ...base, status: 'cancelled' }, null, NOW)).toBe(false);
    expect(canJoin({ ...base, startAt: '2026-06-23T08:00:00Z' }, null, NOW)).toBe(false);
  });
  it('true when no/left/declined membership and ride open', () => {
    expect(canJoin(base, null, NOW)).toBe(true);
    expect(canJoin(base, 'left', NOW)).toBe(true);
  });
});

describe('formatStartAt', () => {
  it('formats an ISO timestamp into a readable local date + time', () => {
    const out = formatStartAt('2026-06-27T15:30:00Z');
    expect(typeof out).toBe('string');
    expect(out.length).toBeGreaterThan(0);
    // contains a year and a colon (time), regardless of locale/timezone
    expect(out).toMatch(/2026/);
    expect(out).toMatch(/:/);
  });
});

import { formatTimeRange, composeRideTimes } from '@/lib/ride-state';

describe('formatTimeRange', () => {
  it('returns just the start when no end', () => {
    expect(formatTimeRange('2026-06-27T15:30:00Z', null)).toMatch(/:/);
  });
  it('returns a range when end is set', () => {
    expect(formatTimeRange('2026-06-27T15:30:00Z', '2026-06-27T18:00:00Z')).toContain('–');
  });
});

describe('composeRideTimes', () => {
  const now = new Date('2026-06-24T00:00:00Z');
  it('composes start and optional end (same day)', () => {
    const r = composeRideTimes('2999-07-04', '08:30', '11:00', now);
    expect('startAt' in r && r.startAt).toBeTruthy();
    expect('endAt' in r && r.endAt).toBeTruthy();
  });
  it('allows an empty end', () => {
    const r = composeRideTimes('2999-07-04', '08:30', '', now) as { startAt: string; endAt: string | null };
    expect(r.endAt).toBeNull();
  });
  it('rejects a past start', () => {
    expect(composeRideTimes('2020-01-01', '08:30', '', now)).toHaveProperty('error');
  });
  it('rejects end before start', () => {
    expect(composeRideTimes('2999-07-04', '11:00', '08:30', now)).toHaveProperty('error');
  });
  it('rejects a missing date or start', () => {
    expect(composeRideTimes('', '08:30', '', now)).toHaveProperty('error');
  });
});
