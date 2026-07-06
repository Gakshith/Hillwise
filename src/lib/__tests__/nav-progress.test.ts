import {
  connectorLine,
  etaSeconds,
  progressAlongRoute,
  remainingAscentM,
} from '@/lib/nav-progress';
import type { ElevationSample, LngLat } from '@/lib/types';

// ~556 m per 0.005° latitude step.
const line: LngLat[] = [
  { lng: 0, lat: 0 },
  { lng: 0, lat: 0.005 },
  { lng: 0, lat: 0.01 },
];

describe('progressAlongRoute', () => {
  it('snaps to the nearest vertex and sums remaining distance', () => {
    const atStart = progressAlongRoute(line, { lng: 0, lat: 0.0001 });
    expect(atStart.index).toBe(0);
    expect(atStart.remainingM).toBeGreaterThan(1000); // ~1113 m total

    const atMid = progressAlongRoute(line, { lng: 0, lat: 0.0049 });
    expect(atMid.index).toBe(1);
    expect(atMid.remainingM).toBeGreaterThan(500);
    expect(atMid.remainingM).toBeLessThan(700); // ~556 m left

    const atEnd = progressAlongRoute(line, { lng: 0, lat: 0.0101 });
    expect(atEnd.index).toBe(2);
    expect(atEnd.remainingM).toBe(0);
  });
});

describe('connectorLine', () => {
  it('links the position to the nearest route vertex (closes the gap)', () => {
    // Rider just off the mid vertex → connector runs from rider to coords[1].
    const seg = connectorLine(line, { lng: 0.0002, lat: 0.0049 });
    expect(seg).toEqual([
      { lng: 0.0002, lat: 0.0049 },
      { lng: 0, lat: 0.005 },
    ]);
  });

  it('returns null when there is no route or no position', () => {
    expect(connectorLine([], { lng: 0, lat: 0 })).toBeNull();
    expect(connectorLine(line, null)).toBeNull();
  });
});

describe('etaSeconds', () => {
  it('is faster on an e-bike than a regular bike', () => {
    expect(etaSeconds(4500, 'bike')).toBe(1000);
    expect(etaSeconds(4500, 'ebike')).toBeLessThan(etaSeconds(4500, 'bike'));
  });
});

describe('remainingAscentM', () => {
  const profile: ElevationSample[] = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 500, elevationM: 50 }, // +50
    { distanceM: 1000, elevationM: 40 }, // -10
  ];
  it('sums positive climb beyond the covered distance', () => {
    expect(remainingAscentM(profile, 0)).toBeCloseTo(50, 5);
    expect(remainingAscentM(profile, 600)).toBeCloseTo(0, 5); // only the downhill remains
  });
});
