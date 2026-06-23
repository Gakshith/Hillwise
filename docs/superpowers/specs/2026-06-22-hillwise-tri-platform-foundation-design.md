# Hillwise — Tri-Platform Foundation (Design)

Date: 2026-06-22
Status: Implemented (foundation); product features pending definition

## Context

Hillwise is a **consumer mobile-first app** to be published on the **Apple App
Store**, **Google Play Store**, and the **Web** from a single codebase. The product
itself (what the app *does*) is not yet defined. This spec covers the **delivery
foundation** built to be correct regardless of the eventual feature set, with a
placeholder MVP shell that exercises the full navigation + build + publish pipeline.

## Decisions

- **Framework:** Expo (SDK 56) + Expo Router + React Native 0.85 + react-native-web.
  One TypeScript codebase → iOS, Android, Web.
- **Backend:** Supabase (auth + Postgres + storage + realtime), wired via
  `@supabase/supabase-js` with public env vars (`EXPO_PUBLIC_SUPABASE_*`).
- **Builds/submission:** EAS (`eas.json` with development/preview/production profiles).
- **Web output:** `single` (client-rendered SPA), **not** `static`. Rationale: static
  prerendering executes the Supabase client in Node, which crashes on Node < 22
  (no native `WebSocket`); SPA mode is also the better fit for a mobile-first app.
- **Bundle/app id:** `com.hillwise.app` (iOS + Android); scheme `hillwise`.
- **Data layer:** TanStack Query provider in place for future server state.

## Architecture

```
src/
  app/                      # Expo Router (file-based, shared across platforms)
    _layout.tsx             # providers (QueryClient, Auth, Theme, SafeArea, Gesture)
                            #   + auth-gated nav via <Stack.Protected guard={session}>
    (auth)/_layout.tsx      # stack for unauthenticated routes
    (auth)/sign-in.tsx
    (auth)/sign-up.tsx
    (tabs)/_layout.tsx      # bottom tabs (Home, Profile) — JS Tabs for web parity
    (tabs)/index.tsx        # home: placeholder list → detail
    (tabs)/profile.tsx      # session info + sign out
    detail/[id].tsx         # dynamic detail route
  components/ui/            # Screen, Button, TextField primitives (themed)
  lib/
    supabase.ts             # cross-platform client; isSupabaseConfigured guard
    auth.tsx                # AuthProvider / useAuth (session source of truth)
    placeholder-data.ts     # sample content (to be replaced by Supabase queries)
  constants/theme.ts        # colors, spacing, fonts, layout
  hooks/                    # color-scheme + theme helpers
```

### Auth gating
`AuthProvider` subscribes to `supabase.auth.onAuthStateChange` and exposes
`{ session, initializing, signOut }`. The root layout renders `Stack.Protected`
groups keyed on `!!session`, so navigation is declaratively gated: no session →
`(auth)`; session → `(tabs)` + `detail`. While the stored session loads,
navigation is suppressed to avoid an auth-screen flash.

### Placeholder mode
When Supabase env vars are absent, `isSupabaseConfigured` is false: the app still
boots, the client is created with harmless placeholders, and auth screens show a
banner. This keeps local/web verification working before a backend exists.

## Components & boundaries

- `Screen` — themed, safe-area-aware, max-width centered container (scroll/center variants).
- `Button` — primary/secondary variants + loading state.
- `TextField` — labelled themed input.
- `supabase` / `useAuth` — the only modules that touch the backend; screens depend
  on them through narrow interfaces.

## Error handling

- Auth errors surfaced via platform-appropriate alerts (`Alert` on native,
  `window.alert` on web).
- Missing route param / unknown item → friendly "not found" in detail screen.
- Unconfigured backend → non-blocking banner, sign-in disabled gracefully.

## Verification (done)

- `npx tsc --noEmit` → clean (exit 0).
- `npm run export:web` → `dist/` SPA built successfully.
- `expo start --web` (port 8088) → app renders; sign-in ↔ sign-up routing works;
  auth guard active; zero console errors; dark mode applied. Screenshots captured.

## Known constraints / follow-ups

- **Node 22 LTS recommended.** Local env is Node 21.5.0; RN 0.85 wants 20.19+/22/24.
  Web SPA build + dev server work on 21, but install warns and Node-side prerender
  does not. EAS uses its own Node for native builds.
- **expo-env.d.ts** is managed/gitignored by expo-cli; CI must run an `expo` command
  (e.g. `expo export`) before `tsc` so CSS-module ambient types exist.
- **Store prerequisites:** Apple Developer ($99/yr), Google Play ($25 one-time);
  Google enforces a testing period for new personal accounts before production.
- **Product spec still required** before real features: defines screens, Supabase
  schema + RLS, and store listings. This foundation is the substrate for that work.

## Out of scope (YAGNI for the foundation)

Push notifications, deep-link OAuth config, payments/IAP, real schema/RLS, store
listing assets, CI/CD workflow — all deferred to feature phases once the product
is defined.
