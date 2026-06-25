import { advanceAlong } from '@/lib/sim-position';
import type { LngLat } from '@/lib/types';

const coords: LngLat[] = [
  { lng: 0, lat: 0 },
  { lng: 0, lat: 0.001 }, // ~111m
  { lng: 0, lat: 0.002 }, // ~222m total
];

describe('advanceAlong', () => {
  it('returns the first point at distance 0', () => {
    expect(advanceAlong(coords, 0)).toEqual(coords[0]);
  });
  it('returns the last point past the end', () => {
    expect(advanceAlong(coords, 1e6)).toEqual(coords[coords.length - 1]);
  });
  it('interpolates within a leg and advances monotonically toward the end', () => {
    const a = advanceAlong(coords, 55);
    const b = advanceAlong(coords, 165);
    expect(a.lat).toBeGreaterThan(0);
    expect(b.lat).toBeGreaterThan(a.lat);
  });
});
