import { scoreEffort } from '@/lib/effort';
import { getElevationProfile } from '@/lib/elevation';
import { getRouteAlternatives } from '@/lib/mapbox';
import type {
  ElevationSample,
  LngLat,
  PlannedRoute,
  RouteGeometry,
  Vehicle,
} from '@/lib/types';

export type PlannerDeps = {
  getRoutes?: (o: LngLat, d: LngLat) => Promise<RouteGeometry[]>;
  getProfile?: (route: RouteGeometry) => Promise<ElevationSample[]>;
};

/** Geocode-free: take coords + vehicle → ranked PlannedRoute[]. */
export async function planRoutes(
  origin: LngLat,
  dest: LngLat,
  vehicle: Vehicle,
  deps: PlannerDeps = {},
): Promise<PlannedRoute[]> {
  const getRoutes = deps.getRoutes ?? ((o, d) => getRouteAlternatives(o, d));
  const getProfile =
    deps.getProfile ?? ((route) => getElevationProfile(route.coordinates));

  const routes = await getRoutes(origin, dest);
  const planned: PlannedRoute[] = [];
  for (const geometry of routes) {
    try {
      const profile = await getProfile(geometry);
      planned.push({ geometry, profile, effort: scoreEffort(profile, vehicle) });
    } catch {
      // Skip routes whose elevation can't be resolved rather than failing the plan.
    }
  }
  return planned.sort((a, b) => a.effort.score - b.effort.score);
}
