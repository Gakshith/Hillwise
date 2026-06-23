import { demoPlan } from '@/lib/demo';

describe('demoPlan', () => {
  it('returns multiple synthetic routes ranked easiest-first', () => {
    const routes = demoPlan('bike');
    expect(routes.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < routes.length; i++) {
      expect(routes[i].effort.score).toBeGreaterThanOrEqual(routes[i - 1].effort.score);
    }
  });

  it('gives every route a non-empty elevation profile and a bucket', () => {
    for (const r of demoPlan('scooter')) {
      expect(r.profile.length).toBeGreaterThan(1);
      expect(['Easy', 'Moderate', 'Hard']).toContain(r.effort.bucket);
    }
  });

  it('scores the same routes easier on an e-bike than on a regular bike', () => {
    const bikeWorst = Math.max(...demoPlan('bike').map((r) => r.effort.score));
    const ebikeWorst = Math.max(...demoPlan('ebike').map((r) => r.effort.score));
    expect(ebikeWorst).toBeLessThan(bikeWorst);
  });
});
