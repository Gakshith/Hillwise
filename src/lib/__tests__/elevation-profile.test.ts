import { getElevationProfile } from '@/lib/elevation';
import type { LngLat } from '@/lib/types';

// Inject a fake elevation reader so the test is deterministic (no tiles fetched).
const coords: LngLat[] = [
  { lng: -122.42, lat: 37.77 },
  { lng: -122.41, lat: 37.78 },
];

describe('getElevationProfile', () => {
  it('returns cumulative-distance samples with elevations', async () => {
    const fakeElevations = (pts: LngLat[]) =>
      Promise.resolve(pts.map((_, i) => 10 + i)); // 10,11,12...
    const profile = await getElevationProfile(coords, {
      spacingM: 400,
      readElevations: fakeElevations,
    });
    expect(profile.length).toBeGreaterThanOrEqual(2);
    expect(profile[0].distanceM).toBe(0);
    expect(profile[0].elevationM).toBe(10);
    // distance is strictly increasing
    for (let i = 1; i < profile.length; i++) {
      expect(profile[i].distanceM).toBeGreaterThan(profile[i - 1].distanceM);
    }
  });

  it('caps the number of samples for long routes', async () => {
    const long: LngLat[] = Array.from({ length: 60 }, (_, i) => ({
      lng: -122 + i * 0.01,
      lat: 37 + i * 0.01,
    }));
    const profile = await getElevationProfile(long, {
      spacingM: 50,
      maxPoints: 10,
      readElevations: (pts) => Promise.resolve(pts.map(() => 100)),
    });
    expect(profile.length).toBeLessThanOrEqual(11); // maxPoints (+ endpoint)
  });
});
