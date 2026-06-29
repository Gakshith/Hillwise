import { formatElapsed, matchEffort, type SegmentBounds, type TimedPoint } from '@/lib/segments-core';

// A segment from (0,0) to (0, 0.01) ≈ 1.1 km north.
const seg: SegmentBounds = { startLng: 0, startLat: 0, endLng: 0, endLat: 0.01 };

// Ride heading north through the segment, 1 point per 60s.
function track(): TimedPoint[] {
  return [
    { lng: 0, lat: -0.002, t: 0 },
    { lng: 0, lat: 0.0, t: 60_000 }, // at start
    { lng: 0, lat: 0.005, t: 120_000 },
    { lng: 0, lat: 0.01, t: 180_000 }, // at end
    { lng: 0, lat: 0.013, t: 240_000 },
  ];
}

test('matches a ride that passes through the segment and times start→end', () => {
  expect(matchEffort(track(), seg)).toBe(120); // 180s - 60s
});

test('returns null when the ride never reaches the start zone', () => {
  const away: TimedPoint[] = [
    { lng: 1, lat: 1, t: 0 },
    { lng: 1, lat: 1.01, t: 100_000 },
  ];
  expect(matchEffort(away, seg)).toBeNull();
});

test('returns null when the ride reaches start but not the end', () => {
  const partial: TimedPoint[] = [
    { lng: 0, lat: 0.0, t: 0 },
    { lng: 0, lat: 0.004, t: 60_000 }, // turns back, never hits end
    { lng: 0, lat: 0.0, t: 120_000 },
  ];
  expect(matchEffort(partial, seg)).toBeNull();
});

test('uses the first start entry and the first subsequent end entry', () => {
  // Two passes; should time the first start to the first end after it.
  const twoPass: TimedPoint[] = [
    { lng: 0, lat: 0.0, t: 0 }, // start (pass 1)
    { lng: 0, lat: 0.01, t: 90_000 }, // end (pass 1)
    { lng: 0, lat: 0.0, t: 300_000 }, // start (pass 2)
    { lng: 0, lat: 0.01, t: 420_000 }, // end (pass 2)
  ];
  expect(matchEffort(twoPass, seg)).toBe(90);
});

test('formatElapsed renders m:ss and h:mm:ss', () => {
  expect(formatElapsed(65)).toBe('1:05');
  expect(formatElapsed(9)).toBe('0:09');
  expect(formatElapsed(3661)).toBe('1:01:01');
});
