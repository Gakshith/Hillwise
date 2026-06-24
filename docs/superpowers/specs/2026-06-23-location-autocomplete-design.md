# Location Autocomplete (Design)

Date: 2026-06-23
Status: Approved

## Context

The Plan screen's From/To are plain text fields; on search we geocode and silently pick
the first match (an known edge case). This adds **as-you-type place suggestions** so riders
pick the exact place, which also removes the ambiguous-first-match problem.

Part of a 3-feature batch (autocomplete → UI/UX polish → live follow-mode nav); this spec
covers autocomplete only.

## Approach

A reusable cross-platform `PlaceField` using the existing `geocode()` (Mapbox Geocoding).
Not the Mapbox Search JS SDK (web-only) or a third-party lib — one component, native + web.

## Component: `PlaceField`

`src/components/place-field.tsx`

Props:
- `label: string`
- `placeholder?: string`
- `value: string` — the text shown
- `onChangeText: (t: string) => void`
- `onSelect: (place: GeocodeResult) => void` — fired when a suggestion is tapped
- `search: (q: string) => Promise<GeocodeResult[]>` — injected (Plan passes `geocode`); enables deterministic tests

Behavior:
- On text change, debounce ~300ms; if `queryIsSearchable(text)` (trimmed length ≥ 3), call
  `search(text)` and show up to 5 suggestions in a list below the field.
- Tapping a suggestion calls `onSelect(place)` and `onChangeText(place.label)`, then clears
  the suggestion list.
- Empty result → a muted "No matches" row. Search error → swallow (keep typing); never crash.
- Reuses themed styling from the existing `TextField` look (backgroundElement, radius).

Helper (pure, TDD'd): `queryIsSearchable(q: string): boolean` → `q.trim().length >= 3`, in
`src/lib/geo-query.ts`.

## Plan screen wiring (`src/app/(tabs)/index.tsx`)

- Replace the two `TextField`s with `PlaceField`s, passing `search={geocode}`.
- Keep `origin`/`dest` text state for display; add `originSel`/`destSel: GeocodeResult | null`
  set by `onSelect`.
- `onFindRoutes`: if a selection exists for both, use those coords directly (no re-geocode);
  otherwise fall back to the current geocode-first-result path. Changing the text after
  selecting clears that selection.

## Error handling

- No matches → inline "No matches" row.
- Network/geocode error → caught in `PlaceField`, suggestions cleared, no crash.
- Unconfigured Mapbox → `geocode` returns `[]` for blank/short queries; suggestions simply
  never appear (consistent with placeholder mode).

## Testing

- Unit: `queryIsSearchable` (boundaries: 2 vs 3 chars, whitespace).
- RTL: render `PlaceField` with a mocked `search`; type ≥3 chars → suggestion text appears →
  press it → `onSelect` called with the place and `onChangeText` called with its label.
- Live: web preview — typing a place shows real Mapbox suggestions; selecting + Find routes works.

## Out of scope

Saved/recent places, current-location reverse-geocode, map-tap to set a point (later).
