const FEET_PER_METER = 3.28084;
const METERS_PER_MILE = 1609.344;

export function metersToFeet(m: number): number {
  return m * FEET_PER_METER;
}

export function metersToMiles(m: number): number {
  return m / METERS_PER_MILE;
}

/** "2.8 mi · 410 ft climb" from distance + ascent in meters. */
export function formatStat(distanceM: number, ascentM: number): string {
  const miles = metersToMiles(distanceM).toFixed(1);
  const feet = Math.round(metersToFeet(ascentM));
  return `${miles} mi · ${feet} ft climb`;
}
