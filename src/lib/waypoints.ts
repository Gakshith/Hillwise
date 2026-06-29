// Pure A/B waypoint state for the route planner. The `active` slot is what a map
// click or a Suggestion fills.
export type Waypoint = { label: string; lng: number; lat: number } | null;
export type WaypointId = 'A' | 'B';
export type WaypointsState = { A: Waypoint; B: Waypoint; active: WaypointId };

export const emptyWaypoints: WaypointsState = { A: null, B: null, active: 'A' };

export function setWaypoint(s: WaypointsState, id: WaypointId, wp: Waypoint): WaypointsState {
  return { ...s, [id]: wp };
}

export function setActiveWaypoint(s: WaypointsState, id: WaypointId): WaypointsState {
  return { ...s, active: id };
}

export function applyToActive(s: WaypointsState, wp: Waypoint): WaypointsState {
  return { ...s, [s.active]: wp };
}

export function swapWaypoints(s: WaypointsState): WaypointsState {
  return { ...s, A: s.B, B: s.A };
}

export function bothSet(s: WaypointsState): boolean {
  return !!s.A && !!s.B;
}
