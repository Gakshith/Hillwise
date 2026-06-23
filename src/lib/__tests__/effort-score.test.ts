import { scoreEffort, rankRoutes, VEHICLE_PROFILES } from '@/lib/effort';
import type { ElevationSample } from '@/lib/types';

const flat: ElevationSample[] = [
  { distanceM: 0, elevationM: 50 },
  { distanceM: 500, elevationM: 50 },
];
const hilly: ElevationSample[] = [
  { distanceM: 0, elevationM: 0 },
  { distanceM: 250, elevationM: 40 }, // 16% climb
  { distanceM: 500, elevationM: 40 },
];

describe('scoreEffort', () => {
  it('rates a flat route Easy with a low score', () => {
    const r = scoreEffort(flat, 'bike');
    expect(r.score).toBeLessThan(10);
    expect(r.bucket).toBe('Easy');
  });

  it('rates a hilly route harder than the same route on an e-bike', () => {
    const bike = scoreEffort(hilly, 'bike');
    const ebike = scoreEffort(hilly, 'ebike');
    expect(bike.score).toBeGreaterThan(ebike.score);
  });

  it('defines profiles for every vehicle, e-bike easiest uphill', () => {
    expect(VEHICLE_PROFILES.ebike.uphillK).toBeLessThan(VEHICLE_PROFILES.bike.uphillK);
    expect(Object.keys(VEHICLE_PROFILES).sort()).toEqual(
      ['bike', 'ebike', 'scooter', 'walk'],
    );
  });
});

describe('rankRoutes', () => {
  it('orders routes easiest-first by effort score', () => {
    const routes = [
      { id: 'hard', samples: hilly },
      { id: 'easy', samples: flat },
    ];
    const ranked = rankRoutes(routes, 'bike', (r) => r.samples);
    expect(ranked.map((r) => r.item.id)).toEqual(['easy', 'hard']);
  });
});
