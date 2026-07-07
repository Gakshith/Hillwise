# Design System Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Hillwise consistent, tactile buttons/chips/cards/inputs across web + native by adding token scales + shared primitives, then rolling them out to the 35 files that currently hand-roll raw `Pressable` styling.

**Architecture:** Three layers, bottom-up. Layer 1 extends `constants/theme.ts` with `Radii`, `Elevation`, `Typography`, and state tokens (additive — existing `Colors`/`Spacing` untouched). Layer 2 builds/upgrades four primitives in `components/ui/` consuming those tokens. Layer 3 swaps raw pressables onto the primitives, screen-batch by screen-batch.

**Tech Stack:** Expo (RN 0.85) + Expo Router, TypeScript strict, react-native-web (hover/focus via Pressable state), jest-expo + @testing-library/react-native.

## Global Constraints

- Node ≥ 22.
- No hardcoded colors — always `useTheme()` + tokens. Theme via `Colors.light`/`Colors.dark`.
- Keep the orange outdoor identity; palette values in `theme.ts` do not change.
- `tsc --noEmit` clean AND full jest green after every task; never commit on red.
- Pure/testable logic stays dependency-free; components import `@/hooks/use-theme`, never `@/lib/supabase` in a way that breaks jest.
- Button v2 stays backward-compatible: existing call sites passing `{label, onPress, variant, loading, disabled, style}` must keep compiling.
- Web-only Pressable state (`hovered`, `focused`) must be guarded so native styling is unaffected.
- Run all commands from the worktree: `.worktrees/feat-design-system/`.

---

## Layer 1 — Tokens

### Task 1: Add Radii, Elevation, Typography, and state tokens

**Files:**
- Modify: `src/constants/theme.ts` (append after `MaxContentWidth`)
- Test: `src/constants/__tests__/theme.test.ts`

**Interfaces:**
- Produces:
  - `Radii: { sm: 8; md: 12; lg: 16; pill: 999 }`
  - `Elevation: { sm: ViewStyle; md: ViewStyle; lg: ViewStyle }` (platform-resolved)
  - `Typography: { h1; h2; title; body; label; caption }`, each `{ fontSize: number; lineHeight: number; fontWeight: TextStyle['fontWeight'] }`
  - `StateOpacity: { hover: 0.92; pressed: 0.85; disabled: 0.5 }`

- [ ] **Step 1: Write the failing test**

```ts
// src/constants/__tests__/theme.test.ts
import { Radii, Typography, StateOpacity, Elevation } from '@/constants/theme';

describe('design tokens', () => {
  it('exposes a radii scale with a pill value', () => {
    expect(Radii.sm).toBe(8);
    expect(Radii.pill).toBe(999);
  });
  it('typography entries carry size, lineHeight and weight', () => {
    expect(Typography.title.fontSize).toBeGreaterThan(Typography.body.fontSize);
    expect(Typography.body.lineHeight).toBeGreaterThan(Typography.body.fontSize);
    expect(Typography.h1.fontWeight).toBe('800');
  });
  it('state opacities descend hover > pressed > disabled', () => {
    expect(StateOpacity.hover).toBeGreaterThan(StateOpacity.pressed);
    expect(StateOpacity.pressed).toBeGreaterThan(StateOpacity.disabled);
  });
  it('elevation presets are objects', () => {
    expect(typeof Elevation.md).toBe('object');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest theme.test -c package.json`
Expected: FAIL — `Radii` is undefined / not exported.

- [ ] **Step 3: Append implementation to `src/constants/theme.ts`**

```ts
import type { TextStyle, ViewStyle } from 'react-native';

export const Radii = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const Elevation = {
  sm: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
    android: { elevation: 2 },
    web: { boxShadow: '0 1px 3px rgba(0,0,0,0.08)' } as ViewStyle,
    default: {},
  })!,
  md: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 6 },
    web: { boxShadow: '0 4px 16px rgba(0,0,0,0.12)' } as ViewStyle,
    default: {},
  })!,
  lg: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 12 },
    web: { boxShadow: '0 8px 32px rgba(0,0,0,0.16)' } as ViewStyle,
    default: {},
  })!,
} as const;

export const Typography = {
  h1: { fontSize: 32, lineHeight: 38, fontWeight: '800' },
  h2: { fontSize: 24, lineHeight: 30, fontWeight: '800' },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} as const satisfies Record<string, TextStyle>;

export const StateOpacity = { hover: 0.92, pressed: 0.85, disabled: 0.5 } as const;
```

Note: `Platform` is already imported at the top of `theme.ts`. Add the `TextStyle, ViewStyle` type import beside it.

- [ ] **Step 4: Run test + tsc**

Run: `npx jest theme.test -c package.json && npx tsc --noEmit`
Expected: PASS + tsc clean.

- [ ] **Step 5: Commit**

```bash
git add src/constants/theme.ts src/constants/__tests__/theme.test.ts
git commit -m "feat(theme): radii, elevation, typography and state tokens"
```

---

## Layer 2 — Primitives

### Task 2: Button v2 (variants, sizes, states)

**Files:**
- Modify: `src/components/ui/button.tsx`
- Test: `src/components/ui/__tests__/button.test.tsx`

**Interfaces:**
- Consumes: `Radii`, `Typography`, `StateOpacity`, `Spacing` from `@/constants/theme`; `useTheme`.
- Produces: `Button` with props
  `{ label: string; onPress: () => void; variant?: 'primary'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; fullWidth?: boolean; icon?: React.ReactNode; loading?: boolean; disabled?: boolean; style?: ViewStyle }`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/__tests__/button.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/components/ui/button';

describe('<Button />', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} />);
    fireEvent.press(screen.getByText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('does not fire onPress when disabled', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} disabled />);
    fireEvent.press(screen.getByText('Save'));
    expect(onPress).not.toHaveBeenCalled();
  });
  it('does not fire onPress when loading', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} loading />);
    // label hidden while loading; press the button role
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
  it('renders danger and ghost variants without crashing', () => {
    render(<Button label="Delete" onPress={() => {}} variant="danger" />);
    render(<Button label="Cancel" onPress={() => {}} variant="ghost" />);
    expect(screen.getByText('Delete')).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest button.test -c package.json`
Expected: FAIL — new variants/disabled-loading behavior not yet implemented (loading test may fail on role).

- [ ] **Step 3: Replace `src/components/ui/button.tsx`**

```tsx
// Button: themed pressable for web + native. Variants primary/secondary/ghost/danger,
// sizes sm/md/lg, hover (web) + pressed + focus + disabled + loading states.
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

const SIZES: Record<Size, { height: number; padH: number; font: keyof typeof Typography }> = {
  sm: { height: 36, padH: Spacing.three, font: 'label' },
  md: { height: 44, padH: Spacing.four, font: 'label' },
  lg: { height: 52, padH: Spacing.four, font: 'title' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  icon,
  loading = false,
  disabled = false,
  style,
}: ButtonProps) {
  const colors = useTheme();
  const isDisabled = disabled || loading;
  const dim = SIZES[size];

  const bg: Record<Variant, string> = {
    primary: colors.accent,
    secondary: colors.backgroundSelected,
    ghost: 'transparent',
    danger: colors.danger,
  };
  const fg: Record<Variant, string> = {
    primary: '#fff',
    secondary: colors.text,
    ghost: colors.accent,
    danger: '#fff',
  };

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }: any) => [
        styles.base,
        { height: dim.height, paddingHorizontal: dim.padH, backgroundColor: bg[variant] },
        variant === 'ghost' && { borderWidth: 1, borderColor: colors.border ?? '#ddd' },
        fullWidth && { alignSelf: 'stretch' },
        hovered && { opacity: StateOpacity.hover },
        pressed && { opacity: StateOpacity.pressed },
        focused && { borderWidth: 2, borderColor: colors.accent },
        isDisabled && { opacity: StateOpacity.disabled },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg[variant]} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[Typography[dim.font], { color: fg[variant] }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
```

- [ ] **Step 4: Run test + tsc**

Run: `npx jest button.test -c package.json && npx tsc --noEmit`
Expected: PASS + tsc clean.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/button.tsx src/components/ui/__tests__/button.test.tsx
git commit -m "feat(ui): Button v2 — variants, sizes, hover/press/focus states"
```

### Task 3: Chip primitive

**Files:**
- Create: `src/components/ui/chip.tsx`
- Test: `src/components/ui/__tests__/chip.test.tsx`

**Interfaces:**
- Consumes: `Radii`, `Spacing`, `Typography`, `StateOpacity`; `useTheme`.
- Produces: `Chip` with `{ label: string; selected?: boolean; onPress: () => void; style?: ViewStyle }`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/__tests__/chip.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Chip } from '@/components/ui/chip';

describe('<Chip />', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Chip label="Difficulty" onPress={onPress} />);
    fireEvent.press(screen.getByText('Difficulty'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('renders selected state', () => {
    render(<Chip label="Type" selected onPress={() => {}} />);
    expect(screen.getByText('Type')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest chip.test -c package.json`
Expected: FAIL — Cannot find module `@/components/ui/chip`.

- [ ] **Step 3: Create `src/components/ui/chip.tsx`**

```tsx
// Chip: pill-shaped toggle for filters and selectors. Selected = accent fill.
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Chip({
  label,
  selected = false,
  onPress,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed, hovered }: any) => [
        styles.chip,
        { borderColor: colors.border ?? '#ddd', backgroundColor: colors.backgroundElement },
        selected && { backgroundColor: colors.accent, borderColor: colors.accent },
        hovered && { opacity: StateOpacity.hover },
        pressed && { opacity: StateOpacity.pressed },
        style,
      ]}>
      <Text style={[Typography.label, { color: selected ? '#fff' : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
```

- [ ] **Step 4: Run test + tsc**

Run: `npx jest chip.test -c package.json && npx tsc --noEmit`
Expected: PASS + tsc clean.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/chip.tsx src/components/ui/__tests__/chip.test.tsx
git commit -m "feat(ui): Chip primitive"
```

### Task 4: Card primitive

**Files:**
- Create: `src/components/ui/card.tsx`
- Test: `src/components/ui/__tests__/card.test.tsx`

**Interfaces:**
- Consumes: `Radii`, `Spacing`, `Elevation`, `StateOpacity`; `useTheme`.
- Produces: `Card` with `{ children: React.ReactNode; onPress?: () => void; elevation?: 'sm'|'md'|'lg'; style?: ViewStyle }`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/__tests__/card.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Card } from '@/components/ui/card';

describe('<Card />', () => {
  it('renders children', () => {
    render(<Card><Text>Body</Text></Card>);
    expect(screen.getByText('Body')).toBeTruthy();
  });
  it('is pressable when onPress is given', () => {
    const onPress = jest.fn();
    render(<Card onPress={onPress}><Text>Tap</Text></Card>);
    fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest card.test -c package.json`
Expected: FAIL — Cannot find module `@/components/ui/card`.

- [ ] **Step 3: Create `src/components/ui/card.tsx`**

```tsx
// Card: themed surface with elevation + radius. Pressable variant lifts on hover (web).
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Elevation, Radii, Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Card({
  children,
  onPress,
  elevation = 'sm',
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  elevation?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
}) {
  const colors = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.backgroundElement,
    borderRadius: Radii.lg,
    padding: Spacing.three,
    ...Elevation[elevation],
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: any) => [
        base,
        hovered && { transform: [{ translateY: -2 }], ...Elevation.md },
        pressed && { opacity: StateOpacity.pressed },
        style,
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({});
```

(Remove the empty `styles` if unused to keep tsc/lint quiet; inline object is fine.)

- [ ] **Step 4: Run test + tsc**

Run: `npx jest card.test -c package.json && npx tsc --noEmit`
Expected: PASS + tsc clean.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/card.tsx src/components/ui/__tests__/card.test.tsx
git commit -m "feat(ui): Card primitive"
```

### Task 5: Input primitive

**Files:**
- Create: `src/components/ui/input.tsx`
- Test: `src/components/ui/__tests__/input.test.tsx`

**Interfaces:**
- Consumes: `Radii`, `Spacing`, `Typography`; `useTheme`.
- Produces: `Input` with `TextInputProps & { label?: string; containerStyle?: ViewStyle }`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/__tests__/input.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Input } from '@/components/ui/input';

describe('<Input />', () => {
  it('renders a label and forwards text changes', () => {
    const onChangeText = jest.fn();
    render(<Input label="Email" placeholder="you@example.com" onChangeText={onChangeText} />);
    expect(screen.getByText('Email')).toBeTruthy();
    fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'a@b.com');
    expect(onChangeText).toHaveBeenCalledWith('a@b.com');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest input.test -c package.json`
Expected: FAIL — Cannot find module `@/components/ui/input`.

- [ ] **Step 3: Create `src/components/ui/input.tsx`**

```tsx
// Input: themed text field with a focus ring and optional label.
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { Radii, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Input({
  label,
  containerStyle,
  onFocus,
  onBlur,
  style,
  ...rest
}: TextInputProps & { label?: string; containerStyle?: ViewStyle }) {
  const colors = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={[Typography.label, { color: colors.textSecondary }]}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textSecondary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.field,
          Typography.body,
          {
            backgroundColor: colors.backgroundElement,
            color: colors.text,
            borderColor: focused ? colors.accent : colors.border ?? '#ddd',
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  field: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: 44,
  },
});
```

- [ ] **Step 4: Run test + tsc**

Run: `npx jest input.test -c package.json && npx tsc --noEmit`
Expected: PASS + tsc clean.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/input.tsx src/components/ui/__tests__/input.test.tsx
git commit -m "feat(ui): Input primitive"
```

---

## Layer 3 — Rollout

**Conversion recipe (applies to every rollout task):**

1. Read the file. Identify each raw `Pressable`/`TouchableOpacity` and classify it:
   - **Labeled action / CTA** → replace with `<Button label=... onPress=... variant=... size=... />`.
     Map: primary CTA → `primary`; cancel/neutral → `secondary`; low-emphasis/inline → `ghost`;
     delete/destructive → `danger`.
   - **Filter/selector pill** → replace with `<Chip label selected onPress />`.
   - **Tappable surface/list row/card** → wrap content in `<Card onPress=... >`.
   - **Text field** → replace with `<Input label ... />`.
   - **Icon-only / bespoke tap target** (avatars, map controls, carousel arrows) → LEAVE as
     `Pressable`, but swap any hardcoded radius/shadow/font to `Radii`/`Elevation`/`Typography`
     tokens. Do not force these into a primitive.
2. Remove now-dead `StyleSheet` entries and unused imports.
3. Preserve all behavior: same `onPress` handlers, same conditional rendering, same a11y.
4. Verify: `npx tsc --noEmit` clean + `npx jest -c package.json` fully green (232+).
5. For files with an existing test, keep it green (adjust queries only if markup changed, never weaken assertions).

**Per-batch commit:** one commit per batch, message `refactor(ui): adopt primitives in <area>`.

### Task 6: Batch A — Explore & shared list UI

**Files (Modify):**
- `src/app/(tabs)/index.tsx`
- `src/components/filter-chips.tsx` (chips → `Chip`; keep the inline dropdown panel + its `zIndex` fix)
- `src/components/explore-route-card.tsx` (→ `Card`)
- `src/components/collections-carousel.tsx`
- `src/components/pagination.tsx` (arrows stay `Pressable` + tokens; page CTA optional `ghost` Button)
- `src/components/vehicle-picker.tsx` (→ `Chip`)
- `src/components/place-field.tsx` (input → `Input`; keep focus-gated dropdown from `fd71c03`)

- [ ] **Step 1: Apply the conversion recipe to each file above.**
- [ ] **Step 2: Run `npx tsc --noEmit` — expect clean.**
- [ ] **Step 3: Run `npx jest -c package.json` — expect all green (filter-chips + any card tests included).**
- [ ] **Step 4: Commit** `refactor(ui): adopt primitives in explore`

### Task 7: Batch B — Rides & competition

**Files (Modify):**
- `src/app/(tabs)/rides.tsx`
- `src/app/ride/create.tsx`
- `src/components/ride-card.tsx` (→ `Card`)
- `src/components/ride-actions.tsx`
- `src/components/member-avatars.tsx` (avatars stay `Pressable` + tokens)
- `src/app/challenges.tsx`
- `src/app/segments.tsx`
- `src/app/leaderboard.tsx`

- [ ] **Step 1: Apply the conversion recipe.**
- [ ] **Step 2: `npx tsc --noEmit` clean.**
- [ ] **Step 3: `npx jest -c package.json` green (join-button test still passes).**
- [ ] **Step 4: Commit** `refactor(ui): adopt primitives in rides`

### Task 8: Batch C — Social & activity

**Files (Modify):**
- `src/app/(tabs)/messages.tsx`
- `src/app/chat/[threadId].tsx`
- `src/components/activity-card.tsx` (→ `Card`)
- `src/app/completed-activities.tsx`
- `src/components/route-actions.tsx`
- `src/components/route-card.tsx` (→ `Card`)
- `src/app/route/[id]/comments.tsx`
- `src/app/saved-routes.tsx`

- [ ] **Step 1: Apply the conversion recipe.**
- [ ] **Step 2: `npx tsc --noEmit` clean.**
- [ ] **Step 3: `npx jest -c package.json` green.**
- [ ] **Step 4: Commit** `refactor(ui): adopt primitives in social`

### Task 9: Batch D — Profile, settings & menu

**Files (Modify):**
- `src/app/(tabs)/profile.tsx`
- `src/app/profile/edit.tsx` (fields → `Input`)
- `src/components/account-menu.tsx` (menu rows → `Card`/`Pressable`+tokens)
- `src/app/settings.tsx` (destructive "Delete account" → `Button variant="danger"`)
- `src/app/stats.tsx`
- `src/app/support.tsx`

- [ ] **Step 1: Apply the conversion recipe.**
- [ ] **Step 2: `npx tsc --noEmit` clean.**
- [ ] **Step 3: `npx jest -c package.json` green.**
- [ ] **Step 4: Commit** `refactor(ui): adopt primitives in profile & settings`

### Task 10: Batch E — Maps & live (highest-risk, do last)

**Files (Modify):**
- `src/app/navigate.tsx`
- `src/app/plan.tsx`
- `src/app/ride/[id]/live.tsx`

Map overlay controls stay `Pressable` (bespoke), retokenized. Only labeled CTAs/sheets → `Button`.

- [ ] **Step 1: Apply the conversion recipe (conservative — preserve map layering + `zIndex`).**
- [ ] **Step 2: `npx tsc --noEmit` clean.**
- [ ] **Step 3: `npx jest -c package.json` green.**
- [ ] **Step 4: Commit** `refactor(ui): adopt primitives in maps & live`

---

## Final verification

- [ ] `npx tsc --noEmit` clean on the branch tip.
- [ ] `npx jest -c package.json` — full suite green (≥232).
- [ ] Whole-branch review via `superpowers:requesting-code-review` (opus) — fix findings.
- [ ] Browser-verify public screens (sign-in, `/watch/<token>`, `/join/<id>`): hover/press/focus visible; light + dark.
- [ ] Hand auth-gated screens to the user with a checklist (Explore chips, rides, profile, settings danger button).
- [ ] `superpowers:finishing-a-development-branch` — merge `feat/design-system` → `feat/group-rides`.

## Notes

- Auth sign-in screen already uses `Button`/`google-button`/`apple-button`; adopt `Input` for its
  email/password fields during Batch D-adjacent work or fold into a quick follow-up if not touched.
- `google-button.tsx` / `apple-button.tsx` are brand-locked (Google/Apple guidelines) — retokenize
  radius/elevation only; do NOT restyle their brand colors or logos.
