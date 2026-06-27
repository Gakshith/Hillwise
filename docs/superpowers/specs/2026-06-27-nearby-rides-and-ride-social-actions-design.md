# Nearby Rides + Ride Social Actions Design

Date: 2026-06-27
Status: Approved

## Slice A — Nearby rides (priority)
Discover feed should surface rides near the user first (SF user → SF rides on top), not dump
far ones. Keep all rides; order near→far.

- Pure `src/lib/geo-distance.ts`:
  - `haversineMeters(a: LngLat, b: LngLat): number`.
  - `nearbyRides(rides: Ride[], origin: LngLat): { ride: Ride; distanceM: number }[]` sorted
    ascending by distance. Pure, TDD'd.
- `(tabs)/rides.tsx` Discover: on mount call `getCurrentLocation()` (expo-location). If a fix
  is returned, render `nearbyRides(...)` order and pass `distanceM` to each card; if denied/null,
  keep the existing soonest-first order (no distance label). "My rides" unchanged.
- `RideCard` gains optional `distanceM?: number` → shows "X mi away" (via `metersToMiles`).

## Slice B — Ride social actions (Comment / Save / Share)
Action row on `RideCard` and ride detail, matching the screenshots' social row — real behavior:
- **Comment** → opens the ride's group chat (`getGroupThread` → `/chat/{id}`); comments already
  ARE the group chat.
- **Save** → bookmark the ride. New `saved_rides` table (migration 0012). Toggles; icon filled
  when saved.
- **Share** → share a link to the ride. `Share.share` (React Native) on native; on web use
  `navigator.share` when available else clipboard copy. URL = `Linking.createURL('/ride/{id}')`.

### Schema — migration 0012_saved_rides.sql
- `saved_rides (user_id uuid, ride_id uuid, created_at timestamptz default now(),
  primary key (user_id, ride_id))`, FKs `auth.users`/`rides` on delete cascade.
- RLS: select/insert/delete where `user_id = auth.uid()`.

### Data — `src/lib/saved-rides.ts`
- `saveRide(userId, rideId)`, `unsaveRide(userId, rideId)`,
  `isRideSaved(userId, rideId): Promise<boolean>`.

### UI — `src/components/ride-actions.tsx` (shared row)
- Three icon+label buttons (Ionicons `chatbubble-outline`, `bookmark`/`bookmark-outline`,
  `share-outline`). Used on the ride detail; a compact variant on `RideCard` footer.

## Testing
- Pure (TDD): `haversineMeters` (~known SF↔Oakland distance), `nearbyRides` ordering.
- DB (live): `saved_rides` RLS (own rows only).
- Browser: feed orders nearest-first with "mi away"; Save toggles + persists; Share opens
  sheet/copies; Comment opens chat.

## Risks
- Web geolocation needs permission; headless preview denies it → falls back to soonest-first
  (must simulate `navigator.geolocation` to demo nearby on web).
- `Share`/`navigator.share` unavailable on some web browsers → clipboard fallback.
