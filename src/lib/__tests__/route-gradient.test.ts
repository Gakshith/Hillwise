import {
  GREEN,
  YELLOW,
  ORANGE,
  RED,
  gradeColor,
  gradeAt,
  colorSegments,
  capSegments,
  gradientStops,
} from '@/lib/route-gradient';
import type { ElevationSample, LngLat } from '@/lib/types';

describe('gradeColor', () => {
  it('maps grade bands to colors', () => {
    expect(gradeColor(0)).toBe(GREEN);
    expect(gradeColor(-0.2)).toBe(GREEN); // downhill = easy
    expect(gradeColor(0.05)).toBe(YELLOW);
    expect(gradeColor(0.08)).toBe(ORANGE);
    expect(gradeColor(0.15)).toBe(RED);
  });
});

describe('gradeAt', () => {
  const profile: ElevationSample[] = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 100, elevationM: 2 }, // 2% grade
    { distanceM: 200, elevationM: 22 }, // 20% grade
  ];
  it('returns the grade of the bracketing segment', () => {
    expect(gradeAt(profile, 50)).toBeCloseTo(0.02, 5);
    expect(gradeAt(profile, 150)).toBeCloseTo(0.2, 5);
  });
  it('clamps out-of-range distances', () => {
    expect(gradeAt(profile, -10)).toBeCloseTo(0.02, 5);
    expect(gradeAt(profile, 999)).toBeCloseTo(0.2, 5);
  });
  it('returns 0 for a degenerate profile', () => {
    expect(gradeAt([{ distanceM: 0, elevationM: 0 }], 10)).toBe(0);
  });
});

describe('colorSegments', () => {
  // ~111m per 0.001° lat. 4 legs: flat, flat, steep, steep.
  const coords: LngLat[] = [
    { lng: 0, lat: 0 },
    { lng: 0, lat: 0.001 },
    { lng: 0, lat: 0.002 },
    { lng: 0, lat: 0.003 },
    { lng: 0, lat: 0.004 },
  ];
  const profile = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 222, elevationM: 2 }, // flat
    { distanceM: 444, elevationM: 60 }, // steep
  ];
  it('merges consecutive same-color legs into runs and joins them', () => {
    const segs = colorSegments(coords, profile);
    expect(segs.length).toBe(2);
    expect(segs[0].color).toBe(GREEN);
    expect(segs[1].color).toBe(RED);
    // runs share the boundary vertex so the lines visually connect
    const lastOfFirst = segs[0].coords[segs[0].coords.length - 1];
    expect(segs[1].coords[0]).toEqual(lastOfFirst);
  });
  it('returns [] for <2 coordinates', () => {
    expect(colorSegments([{ lng: 0, lat: 0 }], profile)).toEqual([]);
  });
});

describe('gradientStops', () => {
  const profile = [
    { distanceM: 0, elevationM: 0 },
    { distanceM: 100, elevationM: 1 }, // 1% -> green
    { distanceM: 200, elevationM: 30 }, // 29% -> red
  ];
  it('returns merged step stops starting at t=0 with strictly increasing t', () => {
    const stops = gradientStops(profile, 200);
    expect(stops[0].t).toBe(0);
    expect(stops[0].color).toBe(GREEN);
    expect(stops.some((s) => s.color === RED)).toBe(true);
    for (let i = 1; i < stops.length; i++) expect(stops[i].t).toBeGreaterThan(stops[i - 1].t);
  });
  it('returns a single green stop for a degenerate profile', () => {
    expect(gradientStops([{ distanceM: 0, elevationM: 0 }], 0)).toEqual([{ t: 0, color: GREEN }]);
  });
});

describe('capSegments', () => {
  it('merges down to at most maxRuns, preserving overall endpoints', () => {
    const segs = Array.from({ length: 20 }, (_, i) => ({
      coords: [{ lng: i, lat: 0 }, { lng: i + 1, lat: 0 }],
      color: i % 2 ? RED : GREEN,
    }));
    const capped = capSegments(segs, 5);
    expect(capped.length).toBeLessThanOrEqual(5);
    expect(capped[0].coords[0]).toEqual({ lng: 0, lat: 0 });
    expect(capped[capped.length - 1].coords[capped[capped.length - 1].coords.length - 1]).toEqual({ lng: 20, lat: 0 });
  });
  it('returns input unchanged when already at/under the cap', () => {
    const segs = [{ coords: [{ lng: 0, lat: 0 }, { lng: 1, lat: 0 }], color: GREEN }];
    expect(capSegments(segs, 8)).toBe(segs);
  });
});
