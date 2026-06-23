import { computeRouteStats } from '@/lib/effort';
import type { ElevationSample } from '@/lib/types';

const samples: ElevationSample[] = [
  { distanceM: 0, elevationM: 0 },
  { distanceM: 100, elevationM: 10 }, // +10 over 100 → 10% grade
  { distanceM: 200, elevationM: 5 }, // -5 over 100 → -5% grade
  { distanceM: 300, elevationM: 5 }, // flat
];

describe('computeRouteStats', () => {
  it('totals ascent, descent, and grades', () => {
    const stats = computeRouteStats(samples);
    expect(stats.distanceM).toBe(300);
    expect(stats.ascentM).toBeCloseTo(10, 5);
    expect(stats.descentM).toBeCloseTo(5, 5);
    expect(stats.maxGrade).toBeCloseTo(0.1, 5);
  });

  it('is safe for an empty/single-sample route', () => {
    expect(computeRouteStats([]).distanceM).toBe(0);
    expect(computeRouteStats([{ distanceM: 0, elevationM: 0 }]).ascentM).toBe(0);
  });
});
