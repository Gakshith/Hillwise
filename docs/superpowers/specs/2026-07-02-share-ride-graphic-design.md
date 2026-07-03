# Shareable Ride Graphic — Design

**Date:** 2026-07-02
**Branch target:** `feat/group-rides` (work branch `feat/share-graphic`)
**Status:** Approved (brainstorming) → ready for plan

## Why

Every shared ride image is free acquisition — Strava's largest organic channel. Hillwise
already renders route maps and ride stats; turning a finished ride into a beautiful
story-format image is the highest attraction-per-effort growth feature. First of three
growth features (share graphic → invite-to-ride links → weekly friends leaderboard); each
gets its own spec/plan.

## Scope (v1)

- **One format: 9:16 story** (1080×1920 proportion) — the viral fitness-share format.
- Card content: route trace on a static map (top ⅔), then distance / moving time /
  elevation gain / avg speed stat row, ride title + date, rider name, Hillwise wordmark
  (bottom ⅓, brand orange accent, dark theme).
- Entry points: **Finish screen** (post-save) and **activity detail** Share action
  ("Share as image" alongside the existing link copy).
- Native: OS share sheet with the PNG (straight into IG stories/WhatsApp).
- Web: PNG download (`hillwise-ride.png`).

### Out of scope (later)

- 1:1 / landscape formats, format toggle.
- Photo-background cards (user ride photos as card background).
- Route/segment/challenge share cards (this is activities only).
- Server-rendered OG share pages (needs web deploy first).

## Architecture

Approach: **client-side view capture**. Render a React card, snapshot to PNG, hand to the
platform share/download path. Reuses existing `static-map.ts` + theme; no server work.
(Rejected: manual canvas composition — reimplements layout painfully; server OG pages —
no deploy yet, and links can't enter IG stories.)

### Components

1. **`src/lib/share-card-core.ts`** — pure, dependency-free, jest-tested.
   - `type ShareCardModel = { mapUrl: string | null; title: string; dateLine: string;
     riderName: string; stats: { label: string; value: string }[] }`
   - `buildCardModel(ride: CompletedRide, meta: ActivityMeta, profile: {name: string})
     → ShareCardModel` — formats mi/ft/mph/duration, 2-line-clampable title, date line;
     `mapUrl` built via the existing static-map helper with the ride geometry, 9:16
     aspect, dark style; `null` when geometry is empty (< 2 coords).

2. **`src/components/share-card.tsx`** — dumb view of `ShareCardModel` at 9:16
   proportions: map (or brand-gradient fallback when `mapUrl` null / image errors) top
   ⅔; stat row + title + rider + Hillwise wordmark bottom ⅓. Rendered offscreen
   (absolutely positioned outside the viewport) at capture time.

3. **`src/lib/share-image.ts`** — platform wrapper, one export
   `shareCardImage(ref): Promise<void>`:
   - native → `react-native-view-shot` `captureRef` → PNG tmp file →
     `expo-sharing.shareAsync`.
   - web → `html-to-image` `toPng` on the card's DOM node → anchor-download
     `hillwise-ride.png`. (`html-to-image` imported web-only.)

### Data flow

Finish / activity-detail screens already hold `CompletedRide` + `ActivityMeta` →
`buildCardModel` → `<ShareCard model ref>` offscreen → user taps Share →
`shareCardImage(ref)` → share sheet (native) or download (web).

## Edge cases

- No geometry → stat-only card on brand gradient (no map).
- Static map fetch error → same gradient fallback via `Image onError`.
- Long titles → 2-line clamp with ellipsis.
- Missing profile name → username → "A rider" (same fallback chain as activity cards).
- Web `navigator.share` file support NOT assumed — download only.

## Testing

- `src/lib/__tests__/share-card-core.test.ts` — unit formatting, date line, stat values,
  `mapUrl: null` fallback on empty geometry. Pure fixtures, no mocks.
- Browser verify: card renders, download produces a correct PNG (real browser — static
  map is a plain `<img>`, no GL needed, so preview-friendly).
- Native share sheet requires a device/EAS dev build — documented, consistent with prior
  features.
- New deps: `react-native-view-shot`, `expo-sharing` (both Expo-compatible),
  `html-to-image` (web only). Pin exact versions via `npx expo install` where supported.

## Sequencing (for the plan)

1. `share-card-core.ts` + tests.
2. `ShareCard` component (visual, gradient fallback).
3. `share-image.ts` + deps.
4. Wire Finish screen + activity detail entry points; browser verify + screenshots.
