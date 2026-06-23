import { planRoutes } from '@/lib/planner';
import type { LngLat, RouteGeometry } from '@/lib/types';

const origin: LngLat = { lng: -122.42, lat: 37.77 };
const dest: LngLat = { lng: -122.41, lat: 37.78 };

const flatRoute: RouteGeometry = {
  distanceM: 800,
  durationS: 200,
  coordinates: [origin, dest],
};
const hillyRoute: RouteGeometry = {
  distanceM: 600,
  durationS: 180,
  coordinates: [origin, dest],
};

describe('planRoutes', () => {
  it('returns routes ranked easiest-first with effort + profile', async () => {
    const ranked = await planRoutes(origin, dest, 'bike', {
      getRoutes: async () => [hillyRoute, flatRoute],
      // flat route → constant elevation; hilly route → big climb
      getProfile: async (route) =>
        route === flatRoute
          ? [
              { distanceM: 0, elevationM: 20 },
              { distanceM: 800, elevationM: 20 },
            ]
          : [
              { distanceM: 0, elevationM: 0 },
              { distanceM: 300, elevationM: 60 },
              { distanceM: 600, elevationM: 60 },
            ],
    });
    expect(ranked).toHaveLength(2);
    expect(ranked[0].geometry).toBe(flatRoute); // easiest first
    expect(ranked[0].effort.bucket).toBe('Easy');
    expect(ranked[1].effort.score).toBeGreaterThan(ranked[0].effort.score);
  });
});
