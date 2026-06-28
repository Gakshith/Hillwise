# Explore Map Screen — Design

Date: 2026-06-28
Status: Approved
Branch target: `feat/group-rides` (or a fresh `feat/explore-map` worktree)

## Goal

Rebuild `(tabs)/index.tsx` into an **AllTrails-style Explore screen**: a full-bleed map with a
floating "Routes" panel (web) / draggable bottom sheet (mobile), filter chips, a "Collections
nearby" carousel, pagination, and map route overlays. Reference: the AllTrails explore screenshot
the user supplied.

The current A→B "least-hilly" planner is **kept** — it moves to a `/plan` stack route opened by the
**Plan New** chip. No planning functionality is lost.

## Platform reality (the central constraint)

- **Web** (`mapbox-gl` JS, already used in `nav-map.web.tsx`): full interactive map — route line
  overlays, start pins, user Home marker, search-radius circle, click-to-set-center, basemap/layer
  switch. The screenshot is achievable on web.
- **Native iOS/Android**: interactive Mapbox (`@rnmapbox/maps`) needs an EAS dev build that does not
  exist yet. Today native renders **static Mapbox images** (`RouteMap`). So on phones the Explore
  map is a static backdrop behind a bottom sheet; the live pan/zoom/overlay map activates once a dev
  build exists. Same backend, no rework — the map component is platform-split (`.web.tsx` + native
  fallback), exactly like the existing `nav-map` pair.

## Data model (migration `0015`)

### `routes` table additions (seeded)
- `rating numeric` (e.g. 4.7), `rating_count int` — the "★ 4.9" display.
- `completed_count int` — the "👤 485" popularity display.
- `surface text` — e.g. `paved` / `gravel` / `mixed`. Lower-fidelity: Hillwise routes are bike
  routes, not hiking trails, so Surface is a **seeded** attribute, not a measured one.

These are seeded to plausible values so the UI looks full now. No reviews/rating-submission UI is
built in this feature (YAGNI) — columns + seed only. Add a real ratings flow when users actually
rate.

### Difficulty — derived, NOT stored
Computed client-side from a route's `ascent` and `distance` (Hillwise is already elevation-aware).
Thresholds (initial, tunable):
- **Easy**: ascent < 250 ft AND distance < 5 mi
- **Hard**: ascent > 1500 ft OR distance > 12 mi
- **Moderate**: everything between

Lives in `src/lib/difficulty.ts` with a self-check. No DB column, no migration cost.

### `collections` + `collection_routes` (new tables)
- `collections`: `id uuid pk`, `title text`, `subtitle text`, `cover_url text`,
  `center_lat numeric`, `center_lng numeric`, `created_at`.
- `collection_routes`: `collection_id` → `route_id`, `position int`.
- RLS: public read. Seed 2–3 Bay Area collections with cover photos and member routes.

### New queries (`src/lib/explore.ts`)
- `listPublicRoutes({ near, radiusMi, filters, page, pageSize=12 })` — public routes
  (`is_public = true`), distance-sorted from `near`, filtered, paginated. Returns
  `{ items, total, page, pageCount }`.
- `listCollectionsNearby(near)` — collections ordered by distance from `near`.

`filters` shape: `{ minDistance?, maxDistance?, minDuration?, maxDuration?, difficulty?[],
vehicle?[], minElevation?, maxElevation?, surface?[] }`.

## Components

### Explore screen — `src/app/(tabs)/index.tsx`
Full-bleed `ExploreMap` with an overlay panel:
- **Web**: floating left panel (`position: absolute`, card style) ≈ 380px wide.
- **Mobile**: `ExploreSheet` — draggable bottom sheet over the static map.
Platform split via `Platform.OS` (no new dependency; a simple animated `View` sheet, not a
gesture-library sheet, unless one is already installed — check `package.json` first; reuse if
present, otherwise a snap-point `Animated` sheet — ponytail: no new dep for a 2-snap sheet).

### `ExploreMap` (`explore-map.web.tsx` + `explore-map.tsx` native fallback)
- Web: mapbox-gl. Draws each visible route as a line layer, a start pin per route, a user **Home**
  marker, and a search-radius circle. `onMapClick(lngLat)` sets the search center. Selecting/hovering
  a route card highlights its line and pans. Basemap switch (streets ↔ USGS/satellite raster) via a
  Layers button + "Try the new USGS Map!" tooltip.
- Native: `RouteMap` static image of the region as a backdrop (no overlays). Layers button hidden.

### `ExploreRouteCard`
Reuses/extends `RouteCard` ("explore" variant): thumbnail (route static map or photo), difficulty
badge, `★ rating`, `👤 completed_count`, name, `duration · distance · ↗ ascent`. Tap → route detail.

### `Pagination`
"1–12 of N" label + page pills (`1 2 3 … last`) + prev/next arrows. Pure, driven by
`{ page, pageCount, total }`. Self-check on the pill-window logic (which pages to show + ellipsis).

### `CollectionsCarousel`
Horizontal scroll of collection cards (cover image + title) with ← → arrow buttons (web) / native
scroll (mobile).

### `FilterChips` bar
Chips: `within X mi` (radius), `Distance/Duration`, `Difficulty`, `Type`, `Elevation`, `Surface`,
then **Plan New**. Each (except Plan New) opens a dropdown (web popover) / sheet (mobile) that edits
the `filters` object and re-runs the query. **Plan New** → `router.push('/plan')`. Honest mapping:
- Difficulty → derived difficulty buckets.
- Distance/Duration, Elevation → real route fields.
- Type → Hillwise `vehicle`.
- Surface → seeded `surface` column.

### `/plan` (`src/app/plan.tsx`)
The existing A→B planner body, moved verbatim out of `(tabs)/index.tsx` into a stack screen. Tab
layout updates so the planner is reachable via Plan New, not a bottom tab.

## Data flow

`Explore` holds state: `center` (user GPS, overridable by map click), `radiusMi`, `filters`,
`page`, `selectedRouteId`. `listPublicRoutes` runs via react-query keyed on
`[center, radiusMi, filters, page]`. Results feed the panel list, pagination, and the map overlays
simultaneously. `listCollectionsNearby(center)` feeds the carousel. Map click → setCenter → query
refetches. Card hover/tap → `setSelectedRouteId` → map highlights.

## Error / empty states
- No GPS permission → center falls back to a default (San Francisco) with a "set your location"
  hint; map click still works.
- No public routes in radius → empty-state card ("No routes nearby — try a wider radius or Plan
  New") instead of a blank panel.
- Mapbox not configured → static placeholder (existing `RouteMap` behavior) + list still works from
  DB.

## Testing
- `difficulty.ts`: unit test the Easy/Moderate/Hard thresholds incl. boundaries.
- `explore.ts`: test `listPublicRoutes` filter + distance-sort + pagination math against a mocked
  Supabase client (follow existing `routes-get.test.ts` / `routes-social.test.ts` patterns).
- `Pagination`: test pill-window + ellipsis logic.
- `ExploreRouteCard`: render test with a fixture (difficulty badge, rating, popularity present).
- tsc clean + full jest suite green at each phase; web verified in `hillwise-web` preview.

## Phasing (for writing-plans)

- **Phase 0 — Data**: migration `0015` (columns + collections tables + seed), `difficulty.ts`,
  `explore.ts` queries + tests.
- **Phase 1 — Shell**: move planner to `/plan`; Explore screen with panel (web) / sheet (mobile),
  `ExploreRouteCard`, `Pagination`, list wired to `listPublicRoutes`. Static map backdrop only.
- **Phase 2 — Interactive map (web)**: `explore-map.web.tsx` overlays, pins, Home marker, radius
  circle, click-to-set-center, list↔map highlight.
- **Phase 3 — Filters**: `FilterChips` bar + dropdowns/sheets wired to `filters`.
- **Phase 4 — Collections + chrome**: `CollectionsCarousel`, Layers/basemap switch + USGS tooltip,
  map tip toast.

## Out of scope / deferred (YAGNI)
- Real user-submitted ratings & reviews flow (columns seeded only).
- Real trail-surface/type sourcing (seeded).
- Native interactive map (waits on EAS dev build; static fallback now).
- Map marker clustering at low zoom (add if route density makes pins overlap).
- GPX import, offline maps.
