# Design System Refresh — Hillwise

**Date:** 2026-07-06
**Status:** Approved (brainstorming)
**Scope:** Global design-system upgrade. Refine the existing orange outdoor identity.
Shared components applied across web + native (one Expo codebase).

## Problem

The app already has a coherent foundation — `src/constants/theme.ts` (orange/warm-neutral
palette, light + dark, `Spacing` scale) and a shared `Button` (primary/secondary + loading).
But interactive UI is inconsistent: **35 files roll their own raw `Pressable` /
`TouchableOpacity` with inline styles** instead of shared components. Radii are ad-hoc
(buttons 12, chips 20, cards 16), every card hand-rolls its own shadow, font sizes are
scattered (13/16/22), and there are **no web hover states** anywhere — so the site feels flat.
The `danger` color exists in the theme but no component can use it.

This is design debt, not a redirection. Keep the palette and identity; make it consistent,
tactile, and polished.

## Goals

1. Consistent buttons, chips, cards, and inputs everywhere via shared primitives.
2. Real interaction states on web + native: hover, pressed, focus-ring, disabled.
3. Token scales for radii, elevation, and typography — one source of truth.
4. No regressions: `tsc` clean, existing 232 tests green throughout.

## Non-Goals

- No new palette / brand direction (identity stays orange outdoor).
- No new features or screens.
- No platform divergence — changes live in shared components, hit web + iOS/Android alike.
- No unrelated refactors beyond swapping raw pressables to primitives.

## Design

### Layer 1 — Tokens (extend `theme.ts`, additive)

Existing `Colors` and `Spacing` unchanged. Add:

- **`Radii`**: `{ sm: 8, md: 12, lg: 16, pill: 999 }`
- **`Elevation`**: `sm | md | lg`, each a cross-platform style object
  (iOS `shadowColor/Opacity/Radius/Offset`, Android `elevation`, web `boxShadow`).
  Helper resolves per `Platform.OS`. Replaces per-component hand-rolled shadows.
- **`Typography`**: `{ h1, h2, title, body, label, caption }`, each
  `{ fontSize, lineHeight, fontWeight }`. Replaces scattered inline sizes.
- **Interaction-state tints**: helpers deriving hover/pressed overlays from `accent`
  and surface colors (light + dark aware).

Light and dark are both polished; tokens are theme-aware so no per-mode component code.

### Layer 2 — Shared primitives (`src/components/ui/`)

- **`Button` v2** — extends the current component (same required props: `label`, `onPress`;
  existing call sites keep working). Adds:
  - `variant`: `primary | secondary | ghost | danger` (danger uses `colors.danger`).
  - `size`: `sm | md | lg` (fixes the hard-coded 50px height).
  - `fullWidth?`, optional leading `icon?`.
  - States: hover (web), pressed, focus-ring (keyboard a11y), disabled, loading.
- **`Chip`** — selected/unselected + hover/press. Replaces the inline `Chip`/`Toggle`
  in `filter-chips.tsx`.
- **`Card`** — themed surface (elevation + radius); optional pressable variant with
  hover-lift for route/activity cards.
- **`Input`** — themed text field with focus ring; used by sign-in, profile, search.

All primitives consume Layer-1 tokens and `useTheme()`; no hardcoded colors.
Web pressables use `({ hovered, pressed })`; native ignores `hovered` gracefully.

### Layer 3 — Rollout

Swap the 35 raw-pressable files onto the primitives, screen by screen, in batches.
Mostly visual changes. Order: primitives (with tests) first, then screens grouped by area
(auth, tabs/explore, rides, profile, activity, settings/menu, public teasers).

## Testing & Verification

- **Primitives**: render tests (renders label, fires `onPress`, respects `disabled`,
  applies variant/size) — pure enough for jest without mocking `lib/supabase`.
- **Guardrail**: `tsc --noEmit` + full jest (232 tests) green after every batch;
  never commit on red (per coding-preferences).
- **Browser verify (self)**: public screens — sign-in, `/watch/<token>`, `/join/<id>` teaser
  — hover/press/focus visible logged-out.
- **Browser verify (user)**: auth-gated screens (Explore, rides, profile, etc.) handed to
  the user with a checklist; cannot cross the login.

## Risks

- **Regression surface** (35 files): mitigated by primitives-first, incremental batches,
  tsc + tests gating each step, work isolated in a git worktree.
- **Web hover on native**: `hovered` is web-only; guard so native styling is unaffected.
- **Call-site drift**: Button v2 stays backward-compatible so existing usages don't break.

## Sequence

worktree → this spec → `writing-plans` → subagent-driven rollout
(Layer 1 tokens → Layer 2 primitives → Layer 3 screen batches) → whole-branch review →
verification → finish branch.
