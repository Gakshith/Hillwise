# Use-My-Location + Profile Revamp + Trip Date/Time Design

Date: 2026-06-24
Status: Approved

## Context
Three UX upgrades on top of the shipped Plan + Group Rides features:
1. **Use my location** — fill a place field from GPS instead of typing.
2. **Profile revamp** — Instagram/WhatsApp-style profile with photo upload + bio + edit.
3. **Trip date/time** — separate Date / Start time / End time on the create-ride form.

### Decisions (brainstormed)
- Avatar: **full photo upload** (Supabase Storage + image picker).
- Profile extras: **bio** (no stats row); name/username/vehicle editable.
- Trip time: **one date + start time + optional end time**, same day.

## Feature 1 — Use my location
- `reverseGeocode(lngLat) → GeocodeResult | null` added to `src/lib/mapbox.ts` (Mapbox
  `geocoding/v5/mapbox.places/{lng},{lat}.json`, returns the top place label + coords).
- `PlaceField` gains an optional `onUseMyLocation` prop; when provided it renders a small
  "Use my location" row (Ionicons `locate`). The Plan "From" field and the create-ride
  "Meeting point" field pass a handler that calls `getCurrentLocation()` → `reverseGeocode()`
  → sets the field text + selection. Falls back to a notify() if permission denied / no fix.
- No new dependency (uses existing expo-location + mapbox).

## Feature 2 — Profile revamp
### Schema / storage (migration 0008)
- `profiles.bio text check (char_length(bio) <= 300)`.
- Supabase Storage bucket `avatars` (public read); `storage.objects` policies: public select;
  authenticated insert/update/delete only on their own folder (`{uid}/...`).

### Data layer — `src/lib/profile.ts`
- `getMyProfile(userId)` → full own row (id, username, full_name, avatar_url, bio, default_vehicle).
- `updateProfile(userId, { fullName, username, bio, defaultVehicle })` → update row; surfaces
  the unique-username error clearly.
- `uploadAvatar(userId, file)` → upload to `avatars/{userId}/avatar.jpg` (upsert), then
  `getPublicUrl` + `updateProfile(avatar_url)` (cache-busted `?t=`). Cross-platform blob read.
- Adds dependency **`expo-image-picker`** (`expo install`) for picking a photo (web uses its
  file-input path).

### Components / screens
- New reusable **`Avatar`** component (`src/components/ui/avatar.tsx`): shows the photo via
  `expo-image` when `avatarUrl` set, else a colored initials circle. Sizes via prop.
- **`(tabs)/profile.tsx`** revamped: centered photo avatar (camera badge), display name,
  `@username`, bio, a vehicle chip, an **Edit profile** button, saved routes (kept), sign out.
- New **`profile/edit.tsx`**: form for name, username, bio, default vehicle (`VehiclePicker`),
  and "Change photo" (image picker → `uploadAvatar`). Validates + saves, then `router.back()`.
- **`user/[id].tsx`** (public profile) shows the photo avatar + bio.
- `MemberAvatars` (roster) and chat bubbles reuse the `Avatar` component so photos appear in
  rosters and chat. `RideCard` host context optional (kept minimal).

## Feature 3 — Trip date/time
### Schema (migration 0008)
- `rides.end_at timestamptz` (nullable).

### Component — `src/components/ui/datetime-field.tsx` (+ `.web.tsx`)
- Web variant renders native `<input type="date">` / `<input type="time">` (great UX, no dep).
- Native variant: labelled `TextField`s (`YYYY-MM-DD`, `HH:MM`) — dependency-free.
- Exposes `DateField` and `TimeField` returning normalized strings.

### Create-ride changes (`ride/create.tsx`)
- Replace the single "Start date & time" text box with **Date**, **Start time**, **End time
  (optional)** fields. Compose `startAt` from date+start; `endAt` from date+end (same day) when
  end provided. Validate: valid date, start in the future, end (if any) after start.
- `CreateRideInput` + `createRide` gain `endAt?: string | null`; `rides.ts` `toRide` maps
  `end_at → endAt`; `Ride` type gains `endAt: string | null`.

### Display
- `ride-state.ts` `formatStartAt` unchanged; add `formatTimeRange(startISO, endISO|null)` →
  e.g. "8:30 AM – 11:00 AM". `RideCard` + ride detail show the range when `endAt` is set.

## Testing
- Pure (TDD): `reverseGeocode` result mapping (mock fetch); `formatTimeRange`; the create-ride
  start/end composition + validation helper (`composeRideTimes(date, start, end)` pure fn).
- Components (RTL): `Avatar` (photo vs initials).
- DB (live): bio column + end_at present; avatars bucket exists; a non-owner cannot write
  another user's avatar path (RLS).
- Browser: use-my-location fills a field; edit profile (name/bio + photo) persists and shows;
  create a ride with date + start + end and see the range.

## Rollout
- Migration `0008_profile_bio_ride_end_avatars.sql` (bio, end_at, avatars bucket + policies)
  applied to live Supabase; types regenerated. `expo install expo-image-picker`.

## Risks
- **Avatar upload cross-platform** (blob vs file URI) — a small `fileFromPicker` helper handles
  web (fetch→blob) and native (fetch(uri)→arrayBuffer). Verify on web.
- **Storage RLS** — owner-folder convention `{uid}/...`; verify a foreign write is rejected.
- **Native date pickers** — deferred (text on native); web uses native inputs. No new dep for
  date/time.
