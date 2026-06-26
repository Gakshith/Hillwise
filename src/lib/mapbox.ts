import type { LngLat, RouteGeometry } from '@/lib/types';

export const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '';
export const isMapboxConfigured = MAPBOX_TOKEN.length > 0;

const BASE = 'https://api.mapbox.com';
type FetchFn = typeof fetch;

export type GeocodeResult = { label: string } & LngLat;

export async function geocode(
  query: string,
  opts: { fetchFn?: FetchFn; proximity?: LngLat } = {},
): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (!q) return [];
  const fetchFn = opts.fetchFn ?? fetch;
  // Bias results toward the user's location so nearby places rank first.
  const prox = opts.proximity
    ? `&proximity=${opts.proximity.lng},${opts.proximity.lat}`
    : '';
  const url =
    `${BASE}/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json` +
    `?limit=5${prox}&access_token=${MAPBOX_TOKEN}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Geocoding failed: ${res.status}`);
  const data = (await res.json()) as {
    features: { place_name: string; center: [number, number] }[];
  };
  return data.features.map((f) => ({
    label: f.place_name,
    lng: f.center[0],
    lat: f.center[1],
  }));
}

/** Reverse-geocode a coordinate to its nearest place label (for "use my location"). */
export async function reverseGeocode(
  point: LngLat,
  opts: { fetchFn?: FetchFn } = {},
): Promise<GeocodeResult | null> {
  const fetchFn = opts.fetchFn ?? fetch;
  const url =
    `${BASE}/geocoding/v5/mapbox.places/${point.lng},${point.lat}.json` +
    `?limit=1&access_token=${MAPBOX_TOKEN}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Reverse geocoding failed: ${res.status}`);
  const data = (await res.json()) as {
    features: { place_name: string; center: [number, number] }[];
  };
  const f = data.features[0];
  if (!f) return null;
  return { label: f.place_name, lng: f.center[0], lat: f.center[1] };
}

export async function getRouteAlternatives(
  origin: LngLat,
  dest: LngLat,
  opts: { fetchFn?: FetchFn } = {},
): Promise<RouteGeometry[]> {
  const fetchFn = opts.fetchFn ?? fetch;
  const coords = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  const url =
    `${BASE}/directions/v5/mapbox/cycling/${coords}` +
    `?alternatives=true&geometries=geojson&overview=full` +
    `&access_token=${MAPBOX_TOKEN}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Directions failed: ${res.status}`);
  const data = (await res.json()) as {
    routes: {
      distance: number;
      duration: number;
      geometry: { coordinates: [number, number][] };
    }[];
  };
  return data.routes.map((r) => ({
    distanceM: r.distance,
    durationS: r.duration,
    coordinates: r.geometry.coordinates.map(([lng, lat]) => ({ lng, lat })),
  }));
}
