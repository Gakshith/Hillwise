// Synthetic routes for demo mode — used when no Mapbox token is configured so the
// full Plan → ranked routes → elevation UI is demonstrable without a backend.
// Replace at runtime with real planRoutes() once EXPO_PUBLIC_MAPBOX_TOKEN is set.

import { scoreEffort } from '@/lib/effort';
import type { ElevationSample, LngLat, PlannedRoute, Vehicle } from '@/lib/types';

// A rough SF line (Mission → Twin Peaks direction) just so geometry is non-empty.
const ORIGIN: LngLat = { lng: -122.4194, lat: 37.7599 };
const DEST: LngLat = { lng: -122.4477, lat: 37.7544 };

/** Build an elevation profile that climbs to `peakM` at the midpoint then eases. */
function profile(distanceM: number, peakM: number, endM: number): ElevationSample[] {
  const mid = distanceM / 2;
  return [
    { distanceM: 0, elevationM: 0 },
    { distanceM: mid, elevationM: peakM },
    { distanceM, elevationM: endM },
  ];
}

type DemoSpec = { distanceM: number; peakM: number; endM: number };

const DEMO_SPECS: DemoSpec[] = [
  { distanceM: 2800, peakM: 20, endM: 15 }, // flat & easy, longer
  { distanceM: 2500, peakM: 60, endM: 40 }, // balanced
  { distanceM: 2100, peakM: 130, endM: 120 }, // short & steep
];

export function demoPlan(vehicle: Vehicle): PlannedRoute[] {
  return DEMO_SPECS.map((spec) => {
    const samples = profile(spec.distanceM, spec.peakM, spec.endM);
    return {
      geometry: {
        coordinates: [ORIGIN, DEST],
        distanceM: spec.distanceM,
        durationS: spec.distanceM / 4, // ~4 m/s placeholder
      },
      profile: samples,
      effort: scoreEffort(samples, vehicle),
    };
  }).sort((a, b) => a.effort.score - b.effort.score);
}
