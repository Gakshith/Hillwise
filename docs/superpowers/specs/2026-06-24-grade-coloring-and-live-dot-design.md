# Grade-Based Route Coloring + Live-Dot Fix (Design)

Date: 2026-06-24
Status: Approved

## Context

Two changes to the map experience:

1. **Route coloring.** Today every route line is drawn solid orange (`#EA580C`) in
   both renderers — the Mapbox **static image** (`static-map.ts`, used by the route-detail
   screen and the native nav fallback) and the **interactive web nav map**
   (`nav-map.web.tsx`). Riders can't tell which stretches are flat vs. steep from the line.
   We want the line colored by **steepness** so flat is green, gentle slope yellow, a real
   climb orange, and a steep hill red.

2. **Live dot.** In follow mode the blue location dot does not appear to move when the
   rider moves. The marker-update code in `nav-map.web.tsx` looks correct, so this is a
   reproduce-first bug — a leading suspect is that on a **desktop browser the GPS position
   never changes**, so the dot legitimately never moves and there is no way to verify.

## Goals

- Route lines colored by uphill grade, consistently across static + web-interactive maps.
- A small on-map legend so the colors are self-explanatory.
- A blue dot that demonstrably follows movement, plus a way to verify it on desktop.
- Pure, unit-tested logic; no regressions to existing tests / typecheck / web build.

## Non-goals

- Native interactive map (`@rnmapbox/maps`) — still out of scope (needs an EAS dev build).
  Native keeps using the static image, which inherits the new coloring for free.
- Turn-by-turn, voice, or auto re-routing.

## Data available

`PlannedRoute` already carries `geometry.coordinates: LngLat[]` (the road polyline) and
`profile: ElevationSample[]` (`{ distanceM, elevationM }`, resampled from the same polyline,
so `profile[i].distanceM` is cumulative distance from the start). `effort.ts` already derives
grade as `rise / run` between consecutive samples. No new data source is needed.

## Task 1 — Grade-based coloring

### New pure module: `src/lib/route-gradient.ts`

- `GRADE_BANDS` — ordered thresholds → colors (uphill grade; flat **and all downhill** = green):
  - `≤ 0.03` → `#16A34A` (green, flat/easy)
  - `≤ 0.06` → `#EAB308` (yellow, gentle slope)
  - `≤ 0.10` → `#F97316` (orange, climb)
  - `> 0.10` → `#DC2626` (red, steep hill)
- `gradeColor(grade: number): string` — band lookup for a signed grade.
- `gradeAt(profile, distanceM): number` — grade of the profile segment covering a cumulative
  distance (uses the `rise/run` of the bracketing samples; clamps to ends).
- `colorSegments(coordinates, profile): { coords: LngLat[]; color: string }[]` — walks the
  polyline accumulating haversine distance, colors each leg by `gradeAt`, and **merges
  consecutive legs that share a color** into runs. Each run repeats the shared vertex so the
  colored lines join visually. Used by the static map.
- `gradientStops(profile, totalDistanceM): { t: number; color: string }[]` — normalized
  `t ∈ [0,1]` stops for Mapbox GL `line-gradient` (step-style: a stop pair at each band
  boundary so bands stay crisp rather than blending). Monotonic non-decreasing `t`.

This module is pure (no Mapbox token, no I/O) and fully unit-tested.

### Static map: `src/lib/static-map.ts` + `route-map.tsx`

- `staticMapUrl` gains an optional `segments` input. When present it emits a GeoJSON
  **`FeatureCollection`** — one `LineString` per color run with simplestyle `stroke` /
  `stroke-width` — instead of the single orange `Feature`. `capCoordinates(…, 100)` still
  caps total points (split the budget across runs) to stay under the URL length limit.
  When `segments` is absent, behavior is unchanged (back-compat for callers/tests).
- `RouteMap` gains optional `profile?: ElevationSample[]`. When provided it builds
  `colorSegments` and passes them through; otherwise it draws the solid line as today.
- The route-detail screen and native `nav-map.tsx` pass `route.profile` to `RouteMap`.

### Web nav map: `src/components/nav-map.web.tsx`

- Source created with `lineMetrics: true`.
- `route-line` paint uses `line-gradient` built from `gradientStops(profile, distanceM)`.
- Receives `profile` + `distanceM` via props from `navigate.tsx`.

### Legend

- A small absolutely-positioned legend chip (green → red, "flatter → steeper") shown over
  the map on the web nav screen and the route-detail map. Themed via `useTheme()`.

## Task 2 — Live-dot fix (reproduce first)

### Reproduce

Run the web app, open Navigate with an active route, and inject a sequence of moving
coordinates (override `navigator.geolocation` from the page) to observe whether the marker
and camera follow.

- **If the marker follows injected movement** → root cause is static desktop GPS. Deliver a
  **simulate-movement** affordance so movement is verifiable and add a regression test.
- **If it does not follow** → real bug in the watch → state → marker pipeline; fix it.

### Simulate-movement affordance

Add an opt-in dev/demo position source that advances a synthetic position **along the active
route** over time, surfaced behind a control on the Navigate screen (e.g. a "Simulate"
toggle visible only in dev / placeholder mode). The Navigate screen chooses between the real
`useWatchLocation()` and the simulated source. The simulator is a small pure-ish module
(`nextSimPosition(coords, elapsedMs, speed)` style) that is unit-tested.

### Regression tests

- `use-watch-location`: mock `expo-location.watchPositionAsync` to emit two positions; assert
  the hook returns the **latest**.
- Simulator module: advancing time moves the position monotonically toward the destination
  and stops at the end.

## File ownership / parallelization

Two streams with disjoint files; the one shared file is integrated last by the lead:

- **Stream A (coloring):** `route-gradient.ts` (new) + tests, `static-map.ts`, `route-map.tsx`,
  `nav-map.tsx` (native), route-detail wiring, legend component.
- **Stream B (live dot):** reproduction, `use-watch-location.ts`, simulator module + tests,
  `navigate.tsx` source selection + simulate toggle.
- **Shared (lead integrates last):** `nav-map.web.tsx` — consumes Stream A's `gradientStops`
  (line-gradient) and Stream B's dot fix; verified together.

## Testing & verification

- TDD for every pure module (`route-gradient`, simulator): RED → GREEN.
- Extend `static-map.test.ts` for the multi-color FeatureCollection path.
- Full gate before "done": `npm test`, `npm run typecheck`, `npm run export:web`, and a
  browser check of the colored line + a moving dot (screenshot evidence).

## Risks

- **Static URL length:** many color runs + 100 points could approach Mapbox's URL limit.
  Mitigate by capping total points across runs and merging same-color runs aggressively.
- **`line-gradient` requires `lineMetrics: true`** and a non-decreasing stop list — covered
  by `gradientStops` invariants and a unit test.
- **Profile vs. polyline length mismatch:** clamp `gradeAt` to the profile's distance range.
