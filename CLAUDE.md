# Hillwise

Cross-platform consumer app — one Expo codebase shipping to iOS, Android and Web.

## Stack

Expo (SDK 56) · React Native · TypeScript · Supabase (auth + Postgres) ·
TanStack Query · EAS for builds. Web target is a **SPA**, not static export.

## Requires Node 22

`.node-version` pins it. Expo SDK 56 fails on newer majors — check `node -v`
before blaming the code.

## Commands

```bash
npm start              # Expo dev server (QR + platform picker)
npm run ios            # iOS simulator
npm run android        # Android emulator
npm run web            # web dev server
npm test               # jest
npm run typecheck      # tsc --noEmit
npm run lint           # expo lint
npm run export:web     # production web bundle
```

## Layout

- `src/` — app code
- `supabase/` — migrations and edge functions
- `jest/` — test setup and helpers
- `app.json` / `eas.json` — Expo and EAS build config

## Conventions

- Auth-gated screens cannot be verified without signing in — say so rather than
  claiming a screen works.
- Restarting the dev server orphans an already-open browser tab on a stale
  bundle; reload the tab after a restart.
- Never commit secrets, `.env` files, build output, or OS metadata.
