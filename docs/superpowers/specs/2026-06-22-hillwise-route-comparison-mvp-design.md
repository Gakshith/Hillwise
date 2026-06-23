# HillWise — Route Comparison MVP (Design)

Date: 2026-06-22
Status: Approved (design); ready for implementation plan

## Context

HillWise is a mobile-first navigation app for riders (cyclists, e-bike, scooter,
delivery, commuters, students, tourists). Normal nav apps optimize for distance or
time; in hilly cities a shorter route can be far harder than a longer flat one.
HillWise makes **elevation, slope, and riding effort first-class routing factors**.

**One-line pitch:** find the easiest/least-hilly route from A to B by showing uphill,
downhill, flat segments, an elevation graph, and an effort score before you ride.

This design builds on the already-shipped foundation (Expo SDK 56 + Expo Router +
Supabase + EAS; auth, theming, UI primitives, CI). See
`2026-06-22-hillwise-tri-platform-foundation-design.md`.

## Decisions (confirmed with user)

- **MVP = route comparison**, not live navigation. Enter A→B, pick vehicle, get 2–3
  routes ranked by hilliness with elevation graph + effort score. Live turn-by-turn,
  GPS tracking, and re-routing are **v2**.
- **Maps + routing = Mapbox all-in-one**: Geocoding (search), Directions (cycling
  profile, alternatives), Terrain (elevation). Native via `@rnmapbox/maps`, web via
  Mapbox GL JS. **Apple Maps rejected**: iOS-only (no Android), and MapKit exposes no
  elevation/hill-aware routing API — can't power the core feature. (Optional post-MVP:
  Apple Maps as an iOS-only display skin; engine stays Mapbox.)
- **Effort = per-vehicle.** Vehicles in v1: **regular bike, e-bike, scooter,
  walking/commuter.** Different uphill penalties per vehicle (e-bike low; bike high).
- **"Safest" routing deferred to v2.** v1 relies on Mapbox's cycling profile for
  baseline bike-friendliness; dedicated bike-lane/traffic safety scoring is later.
- **Units:** miles/feet by default (US/SF focus); metric toggle is a later addition.

## Scope

**In:** place search (geocoding) for A & B; route alternatives; elevation sampling per
route; per-vehicle effort scoring + ranking; map with the selected route drawn;
elevation graph; headline stats; save a route to Supabase; vehicle picker.

**Out (v2+):** live voice nav, GPS tracking & re-routing, background location, safety
scoring, offline maps, social/sharing, metric units toggle.

## Architecture & data flow

```
Search A & B            → Mapbox Geocoding API → coordinates
Request routes          → Mapbox Directions (profile cycling, alternatives=true) → 2–3 routes
Elevation sampling      → sample each route polyline vs Mapbox Terrain (Tilequery/Terrain-RGB)
                          → elevation profile per route
Effort engine (pure fn) → per route: distance, ascent, descent, max/avg grade
                          → vehicle-weighted effort score (0–100) + bucket (Easy/Moderate/Hard)
Rank by effort          → list of route cards (best first)
Display                 → <RouteMap> (route drawn) + <ElevationGraph> + <RouteCard>
Save (optional)         → Supabase saved_routes (RLS: owner-only)
```

Notes:
- Mapbox Directions optimizes for time, not minimal climb, so we **rank the alternatives
  it returns** by our own effort score (pragmatic, honest MVP). Generating extra
  hill-avoiding candidates is a v2 refinement.
- `@rnmapbox/maps` requires a **custom dev build via EAS** (config plugin) — it does NOT
  run in Expo Go. Web uses Mapbox GL JS. Both sit behind one `<RouteMap>` component
  (`route-map.tsx` native + `route-map.web.tsx`).

## Effort engine (core differentiator)

Pure, deterministic, unit-tested function in `src/lib/effort.ts` — no I/O, prime TDD target.

- **Input:** ordered elevation/distance samples for a route + vehicle type.
- **Per segment:** grade = Δelevation / Δdistance; effective effort =
  length × (1 + k_vehicle · penalty(grade)), where uphill grade is penalized, flat is
  neutral, downhill is ~free for bikes/e-bikes (slightly negative) and neutral otherwise.
- **k_vehicle:** bike (high) > scooter (moderate) > walking/commuter (own curve) >
  e-bike (low, motor assist).
- **Output:** normalized score 0–100 + bucket (Easy/Moderate/Hard) + stats
  (distance, total ascent, total descent, max grade). Drives cards like
  “2.8 mi · 95 ft climb · Easy” vs “2.1 mi · 410 ft climb · Hard”.

## Data model (Supabase — new migration `0002_routes.sql`)

- `profiles`: add `default_vehicle text`.
- `saved_routes`: `id uuid pk`, `user_id uuid → auth.users`, `origin_label`,
  `origin_lng/lat`, `dest_label`, `dest_lng/lat`, `vehicle`, `distance_m`,
  `ascent_m`, `descent_m`, `effort_score`, `effort_bucket`, `geometry jsonb`,
  `created_at`. RLS: owner-only select/insert/update/delete.

## New modules & components

- `lib/mapbox.ts` — geocoding + directions clients (token from `EXPO_PUBLIC_MAPBOX_TOKEN`).
- `lib/elevation.ts` — sample route geometry → elevation profile.
- `lib/effort.ts` — pure per-vehicle effort scoring (unit tested).
- `lib/routes.ts` — Supabase save/load of `saved_routes`.
- `components/route-map.tsx` / `.web.tsx` — unified map wrapper.
- `components/elevation-graph.tsx` — elevation profile chart (works on web + native).
- `components/route-card.tsx` — ranked route summary.
- `components/vehicle-picker.tsx` — choose vehicle.
- Screens: `(tabs)/index.tsx` (Plan), `route/[id].tsx` (route detail), updated `profile.tsx`
  (default vehicle, saved routes).

## Error handling

- Geocoding miss / no routes → friendly empty state with retry.
- Mapbox token absent → reuse placeholder-mode pattern: app boots, planning disabled
  with an explanatory banner (mirrors `isSupabaseConfigured`).
- Elevation sampling failure for a route → show route with “elevation unavailable”,
  exclude from ranking rather than crash.
- Offline / network error → inline error, no data loss.

## Testing strategy

- **Unit (TDD):** `lib/effort.ts` — grade penalties, per-vehicle ordering, edge cases
  (flat, all-downhill, missing samples). Deterministic fixtures.
- **Unit:** `lib/elevation.ts` profile math with mocked tile responses.
- **Integration:** mock Mapbox responses → assert ranked output shape.
- **Manual/preview:** web render of Plan screen with a stub route; native dev build smoke test.

## Prerequisites this introduces

- **Mapbox account** + public access token (`EXPO_PUBLIC_MAPBOX_TOKEN`) and a secret
  **download token** for the native SDK config plugin. Free tier covers development.
- From here on, run an **EAS dev build** (`eas build --profile development`) for native;
  Expo Go no longer suffices once `@rnmapbox/maps` is added.

## Risks / open considerations

- Mapbox alternatives may not include a genuinely flatter option in extreme terrain;
  v2 can synthesize hill-avoiding candidates via intermediate waypoints.
- Elevation sampling cost/latency: sample at adaptive spacing; cache by route geometry.
- Web bundle size with Mapbox GL JS — acceptable for SPA; monitor.

## Out of scope (YAGNI for v1)

Live navigation, safety scoring, offline maps, metric toggle, social features,
multi-stop routing, Apple Maps display skin.
