# Planner Redesign — "Your Route" map-forward planner — Design

Date: 2026-06-28
Status: Approved
Branch target: `feat/group-rides` (fresh worktree `feat/planner-redesign`)

## Goal

Replace the form-based `/plan` (A→B "Plan a ride") with a map-forward **"Your Route"** planner
matching the AllTrails-style reference: a full-bleed map with a floating left "Your Route" panel
(web) / bottom sheet (mobile) holding A/B waypoints, an activity dropdown, a Search field,
Suggestions (Home / Current location / Saved places), and a Find-routes flow that draws ranked
routes on the map and lists them as cards. `/plan` is reached from the Explore screen's "Plan New"
chip; the existing planning logic (`planRoutes`, effort ranking, elevation, Start/Save) is kept.

## Platform reality

- **Web** (`mapbox-gl`): full interactive planner map — A/B pins, click-to-set-waypoint, route
  overlays, Layers/USGS basemap switch, Peaks (3D terrain) toggle.
- **Native**: static Mapbox image fallback (`@rnmapbox/maps` needs an EAS dev build, not present).
  Waypoint entry on native uses the panel fields + suggestions, not map clicks.
- The GL map renders in a real browser, not the headless Claude-Preview (its GL tile pipeline is
  blocked there — confirmed during the Explore work). Chrome/fields/cards are preview-verifiable.

## Layout

`src/app/plan.tsx` becomes a full-bleed `<View>`: `PlannerMap` fills it; a floating "Your Route"
panel overlays top-left on web (≈340px, collapsible via an arrow) / a bottom sheet on mobile. A
close (X) returns via `router.back()`. The web root pins an explicit height from
`useWindowDimensions()` (tab/stack screens collapse to 0 height on web otherwise — learned in the
Explore work).

## Left panel (top → bottom)

1. **Header** — "Your Route" + collapse arrow (toggles panel width/visibility) + X (close).
2. **Route images strip** — three thumbnail slots. Empty state: "Route images will appear here".
   After planning: fills with `staticMapUrl` thumbnails of the top ranked routes.
3. **Waypoints**
   - Row: "Waypoints" label + reorder icon (swaps A/B) + **activity dropdown**.
   - **Activity dropdown**: bike / e-bike / scooter / walk (the existing `Vehicle` type), default
     bike. Styled like the screenshot's "Hiking" control. Reuses `VehiclePicker` data
     (`VEHICLE_OPTIONS`/`vehicleLabel`) rendered as a dropdown.
   - **A** (origin) and **B** (destination) fields — existing `PlaceField` (debounced Mapbox
     geocode autocomplete; `onSelect` returns `{label,lng,lat}`). The currently-focused field is
     the **active waypoint**.
4. **Search place** — a `PlaceField` (no A/B label) that fills the active waypoint on select.
5. **Suggestions** — tapping a row fills the **active waypoint** (defaults to A if none focused):
   - **Home** — from the profile's new `home_label`/`home_lng`/`home_lat` (hidden if unset).
   - **Current location** — `getCurrentLocation()` + `reverseGeocode()`.
   - **Saved places** — distinct start points from `listSavedRoutes()` (origin label + coords).
6. **Find routes** — enabled when A and B are set. Calls `planRoutes(A, B, vehicle)` →
   `PlannedRoute[]` ranked easiest-first. Results render as:
   - **On the map**: each route as a line (easiest = accent/thick, others = muted/thin); selecting
     a card highlights its line.
   - **In the panel**: ranked `RouteCard`s; tapping one expands `ElevationGraph` + `RouteLegend` +
     **Start** (`setActiveRoute` → `/navigate`) and **Save** (`saveRoute`, when signed in) —
     identical to the old planner's expanded block.

## Active-waypoint logic (`src/lib/waypoints.ts`, pure + tested)

```
type WaypointId = 'A' | 'B';
type Waypoint = { label: string; lng: number; lat: number } | null;
type WaypointsState = { A: Waypoint; B: Waypoint; active: WaypointId };

setWaypoint(state, id, wp) -> WaypointsState          // sets A or B
setActiveWaypoint(state, id) -> WaypointsState        // focus A or B
applyToActive(state, wp) -> WaypointsState            // fills the active waypoint (map click / suggestion)
swapWaypoints(state) -> WaypointsState                // reorder A<->B
bothSet(state) -> boolean                             // gate Find routes
```

This keeps the screen's reducer-ish behavior in a unit testable in isolation.

## PlannerMap (`planner-map.web.tsx` + `planner-map.tsx`)

Shared props:
```
type PlannerMapProps = {
  a: LngLat | null;
  b: LngLat | null;
  routes: { id: string; coordinates: LngLat[]; effortBucket: EffortBucket }[];
  selectedId: string | null;
  basemap: 'outdoors' | 'satellite' | 'usgs';
  terrain: boolean;                 // Peaks toggle
  onMapClick: (p: LngLat) => void;  // sets active waypoint
  onSelect: (id: string | null) => void;
  onCycleBasemap: () => void;
  onToggleTerrain: () => void;
};
```
- **Web**: mapbox-gl. A pin (green `#16A34A`), B pin (red `#DC2626`), route line layers colored by
  effort bucket (Easy green / Moderate amber / Hard red; selected = thicker + accent). `map.on('click')`
  → `onMapClick`. Layers button (basemap cycle, reuses Explore's USGS raster + tooltip) and a Peaks
  toggle (`map.setTerrain` with `mapbox-dem` source on, null off). Pins use custom DOM markers;
  recenters/fits bounds to A+B (and routes) when they change. Reuses the `ready`-state pattern from
  `explore-map.web.tsx` so overlays apply even if data arrives before style load, and calls
  `map.resize()` on size change.
- **Native**: `RouteMap` static image centered on A/B (or the planned route), no interactivity.

## Profile "Home" (migration `0017`)

- `profiles` add `home_label text`, `home_lng double precision`, `home_lat double precision`.
- `src/lib/profile.ts` `getMyProfile`/`updateProfile` carry the three fields.
- `src/app/profile/edit.tsx`: add a "Home address" `PlaceField` (geocode autocomplete +
  use-my-location) writing the three fields on save.
- Applied to the live project via the Management API (`$SUPABASE_ACCESS_TOKEN`).

## Data flow

`PlannerScreen` holds `WaypointsState`, `vehicle`, `routes: PlannedRoute[]`, `selectedId`,
`basemap`, `terrain`, panel-collapsed. Map click / suggestion / PlaceField select → `applyToActive`
or `setWaypoint`. Find routes → `planRoutes` (react-query mutation or local async, mirroring the old
screen) → `routes`. Home/Saved suggestions load via react-query (`getMyProfile`, `listSavedRoutes`).

## Error / empty states

- No A or B → Find routes disabled.
- `planRoutes` returns none → "No routes found. Try different places." in the panel.
- Mapbox not configured → demo routes (`demoPlan`) + static map placeholder, as today.
- Geolocation denied → Current location row shows a brief "Location unavailable" note; map click +
  manual entry still work.
- Home unset → the Home suggestion row is hidden.

## Testing

- `waypoints.ts`: unit-test `setWaypoint`, `applyToActive` (fills active), `setActiveWaypoint`,
  `swapWaypoints`, `bothSet` incl. boundaries.
- A small pure helper for the activity dropdown options reuses existing `VEHICLE_OPTIONS` (no new
  test needed if unchanged).
- profile lib: extend existing profile tests (if any) for the home fields, else a focused test that
  `updateProfile` includes home fields.
- tsc clean + full jest green at each phase; web verified by build + a real-browser check
  (chrome/fields/cards in headless preview, full map in a real browser).

## Phasing (for writing-plans)

- **Phase 0 — Data**: migration `0017` (profile home fields), `profile.ts` + `profile/edit.tsx`
  home field, `waypoints.ts` + tests.
- **Phase 1 — Panel shell**: rewrite `plan.tsx` layout (full-bleed map placeholder + "Your Route"
  panel: header/collapse/X, waypoints A/B via PlaceField, activity dropdown, Search, Suggestions,
  Find routes → cards + expand/Start/Save). Static map backdrop only.
- **Phase 2 — PlannerMap (web)**: `planner-map.web.tsx` — A/B pins, route overlays, click-to-set,
  fit-bounds, Layers/USGS switch, Peaks/terrain toggle; wire selection ↔ cards.
- **Phase 3 — Polish**: route-images strip fills after planning; collapse animation; empty/error
  states; reorder (swap) button.

## Out of scope / deferred (YAGNI)

- The reference's top toolbar (undo/redo/crop/select, Map content, Preferences) — those are
  map-editing controls, not A→B planning. Omitted.
- Multi-stop routes (>2 waypoints) — A/B only, as today.
- Native interactive map (static fallback until EAS dev build).
- Drag-to-move pins (use click-to-set + fields instead).
