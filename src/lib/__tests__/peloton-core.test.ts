import {
  projectOntoRoute, computeGaps, detectDrops, suggestRegroup, staleness, formatGap,
  type LivePos,
} from '@/lib/peloton-core';

// Route running due north along lng=0 from lat 0 to 0.02 (~2.2 km).
const route: [number, number][] = [[0, 0], [0, 0.01], [0, 0.02]];

test('projectOntoRoute returns along-route distance for an on-route point', () => {
  const { alongM, offRouteM } = projectOntoRoute(0, 0.01, route);
  expect(alongM).toBeGreaterThan(1000); // ~1.1 km in
  expect(alongM).toBeLessThan(1200);
  expect(offRouteM).toBeLessThan(5);
});

test('computeGaps measures each rider behind the front rider, along route', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.01, updatedAt: 0 },
  ];
  const gaps = computeGaps(riders, route);
  const back = gaps.find((g) => g.userId === 'back')!;
  expect(back.gapM).toBeGreaterThan(1000); // ~1.1 km behind
  expect(gaps.find((g) => g.userId === 'front')!.gapM).toBe(0);
});

test('computeGaps falls back to crow distance when route is null', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.0, updatedAt: 0 },
  ];
  const back = computeGaps(riders, null).find((g) => g.userId === 'back')!;
  expect(back.gapM).toBeGreaterThan(2000); // ~2.2 km crow
});

test('detectDrops uses hysteresis: drops at 500m, clears at 350m', () => {
  const at520 = [{ userId: 'x', alongM: 0, gapM: 520 }];
  const first = detectDrops(at520, []);
  expect(first.dropped).toEqual(['x']);
  expect(first.events).toEqual([{ userId: 'x', gapM: 520 }]);
  // Still dropped at 400m (above clear threshold), no new event.
  const at400 = [{ userId: 'x', alongM: 0, gapM: 400 }];
  const second = detectDrops(at400, ['x']);
  expect(second.dropped).toEqual(['x']);
  expect(second.events).toEqual([]);
  // Cleared below 350m.
  const at300 = [{ userId: 'x', alongM: 0, gapM: 300 }];
  expect(detectDrops(at300, ['x']).dropped).toEqual([]);
});

test('suggestRegroup returns the front rider position', () => {
  const riders: LivePos[] = [
    { userId: 'front', lng: 0, lat: 0.02, updatedAt: 0 },
    { userId: 'back', lng: 0, lat: 0.0, updatedAt: 0 },
  ];
  expect(suggestRegroup(riders, route)).toEqual({ lng: 0, lat: 0.02 });
});

test('staleness thresholds', () => {
  expect(staleness(1000, 1000)).toBe('live');
  expect(staleness(0, 20_000)).toBe('stale');
  expect(staleness(0, 70_000)).toBe('gone');
});

test('formatGap: 0 → "Front", sub-km → "+Xm", km → "+X.X km"', () => {
  expect(formatGap(0)).toBe('Front');
  expect(formatGap(120)).toBe('+120 m');
  expect(formatGap(820)).toBe('+820 m');
  expect(formatGap(1000)).toBe('+1.0 km');
  expect(formatGap(2100)).toBe('+2.1 km');
});

test('projectOntoRoute ignores zero-length (duplicate) segments', () => {
  // Duplicate point mid-route must not corrupt the cumulative distance.
  const dup: [number, number][] = [[0, 0], [0, 0], [0, 0.01], [0, 0.02]];
  const { alongM } = projectOntoRoute(0, 0.01, dup);
  expect(alongM).toBeGreaterThan(1000);
  expect(alongM).toBeLessThan(1200);
});
