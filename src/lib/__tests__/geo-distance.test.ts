import { haversineMeters, nearbyRides } from '@/lib/geo-distance';
import type { Ride } from '@/lib/ride-types';

const SF = { lng: -122.4194, lat: 37.7749 };
const OAKLAND = { lng: -122.2712, lat: 37.8044 };

test('haversineMeters ~ SF to Oakland is about 13.4 km', () => {
  const d = haversineMeters(SF, OAKLAND);
  expect(d).toBeGreaterThan(12_500);
  expect(d).toBeLessThan(14_500);
});

test('zero distance for the same point', () => {
  expect(haversineMeters(SF, SF)).toBeLessThan(1);
});

function ride(id: string, lat: number, lng: number): Ride {
  return {
    id, hostId: 'h', title: id, description: null, vehicle: 'bike',
    startAt: '2999-01-01T00:00:00Z', endAt: null, meetLabel: id, meetLat: lat, meetLng: lng,
    joinPolicy: 'open', visibility: 'public', capacity: null, status: 'open', route: null,
    goingCount: 0, createdAt: '2026-06-01T00:00:00Z',
  };
}

test('nearbyRides sorts nearest-first with distances', () => {
  const far = ride('far', 34.0522, -118.2437); // LA
  const near = ride('near', 37.78, -122.41); // SF-ish
  const result = nearbyRides([far, near], SF);
  expect(result.map((r) => r.ride.id)).toEqual(['near', 'far']);
  expect(result[0].distanceM).toBeLessThan(result[1].distanceM);
});
