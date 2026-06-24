# Live Follow-Mode Navigation (Design)

Date: 2026-06-23
Status: Approved

## Context

Riders want to press **Start** on a chosen route and see a Google-Maps-style live
experience: their moving location dot on an interactive map that follows them, with
live remaining distance/climb/ETA. Scope is **follow mode** — NOT turn-by-turn voice
or auto re-routing (a later layer).

## Approach

Today's `RouteMap` is a static image; live nav needs an **interactive** map.
- **Web:** Mapbox GL JS (`mapbox-gl`) — interactive, verifiable in the preview.
- **Native:** `@rnmapbox/maps` needs an EAS dev build (download token, prebuild) and
  cannot run in Expo Go / web preview. To avoid destabilizing the build, native ships a
  **graceful fallback** for now (static route map + live stats), with the interactive
  following map added when a dev build is set up. Documented as a known gap.

## Components / modules

- `src/lib/nav-progress.ts` (pure, TDD): `progressAlongRoute(coords, position)` →
  `{ index, remainingM }` (nearest route vertex + remaining polyline distance);
  `remainingAscentM(profile, fraction)`; `etaSeconds(remainingM, vehicle)` (per-vehicle speed).
- `src/lib/active-route.ts`: tiny in-memory store (`setActiveRoute`/`getActiveRoute`) so a
  planned (unsaved) route can be handed to the Navigate screen without serializing geometry
  through the URL.
- `src/hooks/use-watch-location.ts`: subscribes to `expo-location` `watchPositionAsync`
  (web + native), returns the latest `LngLat | null`.
- `src/components/nav-map.web.tsx`: Mapbox GL JS map — draws the route line, a moving
  location marker, follows the camera, exposes a recenter trigger.
- `src/components/nav-map.tsx`: native fallback (static `RouteMap` + note).
- `src/app/navigate.tsx`: full-screen Navigate screen — `<NavMap>` + live stats overlay
  (remaining distance/climb/ETA) + Recenter + Stop (router.back).

## Flow

Plan → expand a suggested route → **Start** (sets active route, routes to `/navigate`).
Also a **Start** button on the route-detail screen. Navigate reads the active route,
watches location, feeds position to the map + progress math, renders live stats.

## Error handling

- Location permission denied → Navigate shows "Location needed to navigate" + Stop.
- Mapbox unconfigured → map area shows the existing placeholder.
- Native → fallback map + a note that live following needs the app build.

## Testing

- Unit (TDD): `nav-progress` — remaining distance on a known polyline (midpoint ≈ half),
  endpoints (0 at end), ETA per vehicle ordering.
- Live (web): simulate a moving GPS track → dot moves, camera follows, remaining distance
  counts down. (Native interactive map unverified — needs device/dev build.)

## Out of scope

Turn-by-turn directions, voice guidance, auto re-routing, background location, offline maps.
