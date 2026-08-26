# Hillwise

A cross-platform consumer app built from **one codebase** for **iOS, Android, and Web**.

- **Framework:** [Expo](https://expo.dev) (React Native + react-native-web) + Expo Router
- **Backend:** [Supabase](https://supabase.com) (auth, Postgres, storage, realtime)
- **Builds & store submission:** [EAS](https://docs.expo.dev/eas/)

> The app currently ships a **placeholder MVP shell** (auth → tabs → detail) that
> exercises the full navigation, theming, and build pipeline on all three platforms.
> Real features are added on top once the product is defined.

## Setup

```bash
npm install
cp .env.example .env   # then fill in your Supabase + Mapbox keys
```

Required env vars (all `EXPO_PUBLIC_`, safe to ship in the client bundle):

| Var | Where | Purpose |
|-----|-------|---------|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase → Settings → API | Backend URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API | Public anon/publishable key |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Mapbox → Account → Tokens | Maps, geocoding, directions, terrain elevation |

> Requires **Node 20.19+ / 22 / 24 LTS** (React Native 0.85 engine requirement).

## Run

```bash
npm run web       # http://localhost:8081 in the browser
npm run ios       # iOS simulator (macOS)
npm run android   # Android emulator
npm start         # dev server; choose a target
```

Without Supabase keys the app boots in "placeholder mode": the UI renders but
sign-in/sign-up are disabled (a banner explains this).

## Project structure

```
src/
  app/                 # Expo Router routes (file-based, shared across platforms)
    _layout.tsx        # providers + auth-gated navigation (Stack.Protected)
    (auth)/            # sign-in, sign-up
    (tabs)/            # home (list), profile
    detail/[id].tsx    # dynamic detail route
  components/ui/        # Screen, Button, TextField primitives
  lib/                  # supabase + auth + routing core:
                        #   mapbox.ts (geocoding/directions), elevation.ts
                        #   (terrain-rgb profile), effort.ts (per-vehicle
                        #   scoring), planner.ts (ranked routes), routes.ts
                        #   (saved routes), units.ts, types.ts
  constants/, hooks/    # theme + color-scheme helpers
```

## Routing core

The hill-aware routing engine lives in `src/lib/` and is fully unit-tested with mocks —
no Mapbox token or live Supabase needed to build or test it:

```bash
npm test            # jest unit suite
```

`planRoutes(origin, dest, vehicle)` returns 2–3 routes ranked easiest-first, each with an
elevation profile and a per-vehicle effort score (Easy/Moderate/Hard). It needs
`EXPO_PUBLIC_MAPBOX_TOKEN` at runtime. Native map rendering (Plan 2) uses `@rnmapbox/maps`,
which requires an **EAS dev build** — it does not run in Expo Go.

## Build & publish

| Target  | Command |
|---------|---------|
| Web (static) | `npm run export:web` → deploy `dist/` to Vercel/Netlify/Cloudflare Pages |
| iOS    | `eas build --platform ios --profile production` then `eas submit -p ios` |
| Android | `eas build --platform android --profile production` then `eas submit -p android` |

EAS profiles are defined in `eas.json`. Store submission requires an Apple
Developer account ($99/yr) and a Google Play Developer account ($25 one-time).

## Quality

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
```

## Projectspace Workflow

- Private memory: `../../memory/`
- Plans: `../../plans/`
- Artifacts: `../../artifacts/`
- Keep projectspace memory/plans out of this GitHub repo unless a document is intentionally public.
