import { setActiveRoute, getActiveRoute, clearActiveRoute } from '@/lib/active-route';
import type { PlannedRoute } from '@/lib/types';

const fixture: PlannedRoute = {
  geometry: {
    coordinates: [
      { lng: -122.4194, lat: 37.7749 },
      { lng: -122.42, lat: 37.78 },
    ],
    distanceM: 1200,
    durationS: 600,
  },
  profile: [
    { distanceM: 0, elevationM: 10 },
    { distanceM: 1200, elevationM: 50 },
  ],
  effort: {
    score: 42,
    bucket: 'Moderate',
    stats: {
      distanceM: 1200,
      ascentM: 40,
      descentM: 0,
      maxGrade: 0.1,
      avgGrade: 0.05,
    },
  },
};

describe('active-route store', () => {
  afterEach(() => {
    clearActiveRoute();
  });

  it('returns the same route after set then get', () => {
    setActiveRoute(fixture);
    expect(getActiveRoute()).toBe(fixture);
  });

  it('returns null after clear', () => {
    setActiveRoute(fixture);
    clearActiveRoute();
    expect(getActiveRoute()).toBeNull();
  });
});
