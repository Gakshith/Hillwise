# Shareable Ride Graphic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 9:16 story-format share image for any completed ride — route map + stats + Hillwise brand — via OS share sheet (native) or PNG download (web), from the Finish screen and activity detail.

**Architecture:** Pure model builder (`share-card-core.ts`) feeds a dumb 9:16 `ShareCard` view rendered offscreen; `share-image.ts` snapshots it (`react-native-view-shot` native / `html-to-image` web) and hands the PNG to `expo-sharing` (native) or an anchor download (web). Static route map via existing `staticMapUrl`.

**Tech Stack:** Expo Router + TypeScript, `react-native-view-shot`, `expo-sharing`, `html-to-image` (web-only), Mapbox Static Images (existing helper), jest.

## Global Constraints

- Node ≥ 22. Code lives only in `Git/Hillwise/`.
- Pure logic in dependency-free `*-core.ts` (jest-testable, NO import of `@/lib/supabase` or expo modules).
- Never commit on red `tsc`; gate `npm run typecheck` AND `npm test` before every commit.
- One format only: 9:16 story (1080×1920 proportion). No 1:1/landscape, no photo backgrounds, no route/segment cards (out of scope per spec).
- Fallbacks: geometry < 2 coords → `mapUrl: null` → brand-gradient card; rider name fallback chain name → username → "A rider".
- Web share = PNG download named `hillwise-ride.png`; do NOT use `navigator.share`.
- Install deps with `npx expo install react-native-view-shot expo-sharing` (Expo-pinned) and `npm i html-to-image`.
- Test command: `npm test`. Typecheck: `npm run typecheck`.

---

## File Structure

- `src/lib/share-card-core.ts` + `src/lib/__tests__/share-card-core.test.ts` — pure model builder (Task 1).
- `src/components/share-card.tsx` — dumb 9:16 card view (Task 2).
- `src/lib/share-image.ts` — capture + share/download platform wrapper, deps installed here (Task 3).
- Modify `src/app/activity/finish.tsx` and `src/app/activity/[id]/…` detail screen — entry points (Task 4).

---

### Task 1: `share-card-core.ts` — pure card model

**Files:**
- Create: `src/lib/share-card-core.ts`
- Test: `src/lib/__tests__/share-card-core.test.ts`

**Interfaces:**
- Consumes: `staticMapUrl(coords, opts)` from `@/lib/static-map` (existing), `MAPBOX_TOKEN` from `@/lib/mapbox` — NOTE: to keep this module pure/testable, the token and a `staticMapUrl` builder are PARAMETERS, not imports.
- Produces:
  - `type ShareCardStat = { label: string; value: string }`
  - `type ShareCardModel = { mapUrl: string | null; title: string; dateLine: string; riderName: string; stats: ShareCardStat[] }`
  - `buildCardModel(input: { title: string; startedAt: string; distanceM: number; durationS: number; ascentM: number; avgSpeedMps: number; coords: { lng: number; lat: number }[]; riderName: string | null; riderUsername: string | null }, mapUrlFor: (coords: { lng: number; lat: number }[]) => string): ShareCardModel`

- [ ] **Step 1: Write the failing test**

```typescript
import { buildCardModel } from '@/lib/share-card-core';

const base = {
  title: 'Sunset Headlands Loop',
  startedAt: '2026-07-01T18:05:00Z',
  distanceM: 32186, // 20.0 mi
  durationS: 5400, // 1h 30m
  ascentM: 610, // ~2001 ft
  avgSpeedMps: 5.96, // ~13.3 mph
  coords: [
    { lng: -122.5, lat: 37.83 },
    { lng: -122.49, lat: 37.84 },
  ],
  riderName: 'Ada Lovelace',
  riderUsername: 'ada',
};
const mapUrlFor = (coords: { lng: number; lat: number }[]) => `map://${coords.length}`;

test('builds stats, title, rider and map url', () => {
  const m = buildCardModel(base, mapUrlFor);
  expect(m.title).toBe('Sunset Headlands Loop');
  expect(m.riderName).toBe('Ada Lovelace');
  expect(m.mapUrl).toBe('map://2');
  expect(m.stats).toEqual([
    { label: 'Distance', value: '20.0 mi' },
    { label: 'Time', value: '1h 30m' },
    { label: 'Elev Gain', value: '2,001 ft' },
    { label: 'Avg Speed', value: '13.3 mph' },
  ]);
});

test('dateLine formats the start date', () => {
  const m = buildCardModel(base, mapUrlFor);
  // Local-date formatted like "Jul 1, 2026" (locale default; assert month+year present)
  expect(m.dateLine).toContain('2026');
  expect(m.dateLine.length).toBeGreaterThan(5);
});

test('mapUrl is null when geometry has fewer than 2 coords', () => {
  const m = buildCardModel({ ...base, coords: [] }, mapUrlFor);
  expect(m.mapUrl).toBeNull();
  const one = buildCardModel({ ...base, coords: [base.coords[0]] }, mapUrlFor);
  expect(one.mapUrl).toBeNull();
});

test('rider name falls back name → username → "A rider"', () => {
  expect(buildCardModel({ ...base, riderName: null }, mapUrlFor).riderName).toBe('ada');
  expect(
    buildCardModel({ ...base, riderName: null, riderUsername: null }, mapUrlFor).riderName,
  ).toBe('A rider');
});

test('sub-hour duration renders minutes only', () => {
  const m = buildCardModel({ ...base, durationS: 2460 }, mapUrlFor); // 41m
  expect(m.stats.find((s) => s.label === 'Time')!.value).toBe('41m');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest share-card-core`
Expected: FAIL — `Cannot find module '@/lib/share-card-core'`.

- [ ] **Step 3: Implement**

```typescript
// Pure share-card model builder. Dependency-free: the static-map URL builder is
// injected so jest can test this without expo/env imports.

export type ShareCardStat = { label: string; value: string };
export type ShareCardModel = {
  mapUrl: string | null;
  title: string;
  dateLine: string;
  riderName: string;
  stats: ShareCardStat[];
};

type LngLatIn = { lng: number; lat: number };

export type ShareCardInput = {
  title: string;
  startedAt: string; // ISO
  distanceM: number;
  durationS: number;
  ascentM: number;
  avgSpeedMps: number;
  coords: LngLatIn[];
  riderName: string | null;
  riderUsername: string | null;
};

const M_PER_MI = 1609.34;
const FT_PER_M = 3.28084;

function duration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function buildCardModel(
  input: ShareCardInput,
  mapUrlFor: (coords: LngLatIn[]) => string,
): ShareCardModel {
  const mi = input.distanceM / M_PER_MI;
  const ft = Math.round(input.ascentM * FT_PER_M);
  const mph = input.avgSpeedMps * 2.23694;
  return {
    mapUrl: input.coords.length >= 2 ? mapUrlFor(input.coords) : null,
    title: input.title,
    dateLine: new Date(input.startedAt).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric',
    }),
    riderName: input.riderName || input.riderUsername || 'A rider',
    stats: [
      { label: 'Distance', value: `${mi.toFixed(1)} mi` },
      { label: 'Time', value: duration(input.durationS) },
      { label: 'Elev Gain', value: `${ft.toLocaleString('en-US')} ft` },
      { label: 'Avg Speed', value: `${mph.toFixed(1)} mph` },
    ],
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest share-card-core`
Expected: PASS (5 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck && git add src/lib/share-card-core.ts src/lib/__tests__/share-card-core.test.ts && \
git commit -m "feat(share): pure share-card model builder"
```

---

### Task 2: `ShareCard` component

**Files:**
- Create: `src/components/share-card.tsx`

**Interfaces:**
- Consumes: `ShareCardModel` from Task 1; theme via `useTheme()` from `@/hooks/use-theme`; `Spacing` from `@/constants/theme`.
- Produces: `ShareCard({ model }: { model: ShareCardModel })` — a fixed-size 360×640 view (9:16; capture at pixelRatio 3 → 1080×1920). Root `View` must accept a forwarded ref (`React.forwardRef<View, …>`) so capture can target it.

- [ ] **Step 1: Implement the component**

```tsx
// 9:16 story share card. Dumb view of ShareCardModel; rendered offscreen and
// snapshotted by share-image.ts. Fixed 360x640 layout, captured at 3x = 1080x1920.
import React, { forwardRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { ShareCardModel } from '@/lib/share-card-core';

const ORANGE = '#EA580C';
const BG = '#0B0F0C';

export const ShareCard = forwardRef<View, { model: ShareCardModel }>(function ShareCard(
  { model },
  ref,
) {
  const [mapFailed, setMapFailed] = useState(false);
  const showMap = model.mapUrl !== null && !mapFailed;
  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      {showMap ? (
        <Image
          source={{ uri: model.mapUrl! }}
          style={styles.map}
          resizeMode="cover"
          onError={() => setMapFailed(true)}
        />
      ) : (
        <View style={[styles.map, styles.gradientFallback]} />
      )}
      <View style={styles.footer}>
        <Text style={styles.title} numberOfLines={2}>{model.title}</Text>
        <Text style={styles.sub}>{model.riderName} · {model.dateLine}</Text>
        <View style={styles.statRow}>
          {model.stats.map((s) => (
            <View key={s.label} style={styles.stat}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.brand}>HILLWISE</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: 360, height: 640, backgroundColor: BG },
  map: { width: 360, height: 426 },
  gradientFallback: { backgroundColor: '#17301F' }, // ponytail: flat brand green; real gradient needs expo-linear-gradient
  footer: { flex: 1, paddingHorizontal: 20, paddingTop: 18, justifyContent: 'space-between', paddingBottom: 16 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: '#9CA39D', fontSize: 14, marginTop: 2 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  stat: { alignItems: 'flex-start' },
  statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  statLabel: { color: '#9CA39D', fontSize: 11, marginTop: 2 },
  brand: { color: ORANGE, fontSize: 16, fontWeight: '900', letterSpacing: 4, marginTop: 12 },
});
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/components/share-card.tsx && git commit -m "feat(share): 9:16 ShareCard story view"
```

---

### Task 3: `share-image.ts` + deps

**Files:**
- Create: `src/lib/share-image.ts`
- Modify: `package.json` (+ lockfile) via installs

**Interfaces:**
- Consumes: a React ref to the rendered `ShareCard` root `View`.
- Produces: `shareCardImage(ref: React.RefObject<View | null>): Promise<void>` — captures and shares (native) / downloads `hillwise-ride.png` (web).

- [ ] **Step 1: Install deps**

```bash
npx expo install react-native-view-shot expo-sharing && npm i html-to-image
```
Expected: versions added to package.json without peer errors.

- [ ] **Step 2: Implement**

```typescript
// Capture the offscreen ShareCard and hand it to the platform share path.
// Native: view-shot -> tmp PNG file -> expo-sharing sheet.
// Web: html-to-image on the card's DOM node -> anchor download.
import { Platform, type View } from 'react-native';
import type { RefObject } from 'react';

const PIXEL_RATIO = 3; // 360x640 layout -> 1080x1920 output

export async function shareCardImage(ref: RefObject<View | null>): Promise<void> {
  if (!ref.current) throw new Error('Share card is not mounted');

  if (Platform.OS === 'web') {
    const { toPng } = await import('html-to-image');
    // react-native-web renders the View as a DOM element.
    const node = ref.current as unknown as HTMLElement;
    const dataUrl = await toPng(node, { pixelRatio: PIXEL_RATIO, cacheBust: true });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'hillwise-ride.png';
    a.click();
    return;
  }

  const { captureRef } = await import('react-native-view-shot');
  const Sharing = await import('expo-sharing');
  const uri = await captureRef(ref, { format: 'png', quality: 1 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'image/png' });
  }
}
```

- [ ] **Step 3: Typecheck + full suite**

Run: `npm run typecheck && npm test`
Expected: both pass (no new tests here — platform glue; covered by browser verify in Task 4).

- [ ] **Step 4: Commit**

```bash
git add src/lib/share-image.ts package.json package-lock.json && \
git commit -m "feat(share): capture + share/download wrapper (view-shot / html-to-image)"
```

---

### Task 4: Entry points + browser verify

**Files:**
- Modify: `src/app/activity/finish.tsx` — add Share button after save succeeds.
- Modify: `src/app/activity/[id]/index.tsx` (the activity detail screen; it has no share wiring yet — add a "Share" action that shares the image; there is no existing link-share on this screen, so image share IS the Share action here).

**Interfaces:**
- Consumes: `buildCardModel` (Task 1), `ShareCard` (Task 2), `shareCardImage` (Task 3), `staticMapUrl` + `MAPBOX_TOKEN` (existing).

- [ ] **Step 1: Add a shared helper for the map-url closure**

In each screen, build the model like this (the injected builder keeps core pure):

```tsx
import { useRef } from 'react';
import type { View } from 'react-native';
import { ShareCard } from '@/components/share-card';
import { buildCardModel } from '@/lib/share-card-core';
import { shareCardImage } from '@/lib/share-image';
import { staticMapUrl } from '@/lib/static-map';
import { MAPBOX_TOKEN } from '@/lib/mapbox';

const cardRef = useRef<View>(null);
const coords = (ride.geometry as unknown as { coordinates?: { lng: number; lat: number }[] }).coordinates ?? [];
const model = buildCardModel(
  {
    title: ride.title, startedAt: ride.started_at, distanceM: ride.distance_m,
    durationS: ride.duration_s, ascentM: ride.ascent_m, avgSpeedMps: ride.avg_speed_mps,
    coords, riderName: profileName ?? null, riderUsername: username ?? null,
  },
  (c) => staticMapUrl(c, { token: MAPBOX_TOKEN, width: 360, height: 426, style: 'mapbox/dark-v11' }),
);
```

Render offscreen + button:

```tsx
{/* Offscreen share card (captured on demand) */}
<View style={{ position: 'absolute', left: -9999, top: 0 }} pointerEvents="none">
  <ShareCard ref={cardRef} model={model} />
</View>
<Button title="Share" onPress={() => shareCardImage(cardRef)} />
```

Match each screen's existing button component/styles (`@/components/ui/button` or the screen's action row). Rider name/username come from the data the screen already loads (`ActivityMeta.authorName` on detail; the signed-in profile on finish — reuse whatever profile data the screen already has; do not add new queries if the name is already present).

- [ ] **Step 2: Typecheck + full suite**

Run: `npm run typecheck && npm test`
Expected: both pass.

- [ ] **Step 3: Browser verify (real browser, logged in)**

Start `hillwise-web` (port 8088). Open an activity detail with a recorded ride → tap "Share as image" → confirm `hillwise-ride.png` downloads and the PNG shows map trace + 4 stats + title + rider + HILLWISE wordmark at story proportions. Also verify the no-geometry fallback (any seed activity without track → gradient card). Save the downloaded PNG + a screenshot to `projects/Hillwise/Artifacts/`.

- [ ] **Step 4: Commit**

```bash
git add src/app/activity && git commit -m "feat(share): share-as-image entry points on finish + activity detail"
```

---

## Final verification

- [ ] `npm run typecheck` clean; `npm test` green (baseline 208 + 5 new = ~213).
- [ ] Browser evidence in `Artifacts/`: downloaded story PNG (map card + fallback card).
- [ ] Native share sheet untested without a device/EAS build — note in ROADMAP (consistent caveat).
- [ ] Update `Plans/ROADMAP.md`: share graphic shipped (feature 1 of 3 growth features); invite links + weekly leaderboard queued.
