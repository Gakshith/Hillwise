export type LngLat = { lng: number; lat: number };

export type Vehicle = 'bike' | 'ebike' | 'scooter' | 'walk';

/** A point along a route: cumulative distance from start + elevation. */
export type ElevationSample = { distanceM: number; elevationM: number };

/** A candidate route returned by directions. */
export type RouteGeometry = {
  coordinates: LngLat[];
  distanceM: number;
  durationS: number;
};

export type RouteStats = {
  distanceM: number;
  ascentM: number;
  descentM: number;
  maxGrade: number; // fraction, e.g. 0.12 = 12%
  avgGrade: number; // fraction over uphill segments
};

export type EffortBucket = 'Easy' | 'Moderate' | 'Hard';

export type EffortResult = {
  score: number; // 0–100
  bucket: EffortBucket;
  stats: RouteStats;
};

export type PlannedRoute = {
  geometry: RouteGeometry;
  profile: ElevationSample[];
  effort: EffortResult;
};
