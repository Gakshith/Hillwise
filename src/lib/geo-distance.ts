// Pure geo helpers for ordering rides by proximity to the user. No I/O.
import type { LngLat } from '@/lib/types';
import type { Ride } from '@/lib/ride-types';

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance between two lng/lat points, in meters. */
export function haversineMeters(a: LngLat, b: LngLat): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const lat1 = rad(a.lat);
  const lat2 = rad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(h));
}

/** Rides annotated with distance from `origin`, nearest first. */
export function nearbyRides(rides: Ride[], origin: LngLat): { ride: Ride; distanceM: number }[] {
  return rides
    .map((ride) => ({
      ride,
      distanceM: haversineMeters(origin, { lng: ride.meetLng, lat: ride.meetLat }),
    }))
    .sort((a, b) => a.distanceM - b.distanceM);
}
