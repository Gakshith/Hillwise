// PlaceField: a themed text input with as-you-type place suggestions. Cross-platform
// (uses an injected `search` — the Plan screen passes Mapbox geocode). Selecting a
// suggestion hands back the full {label, lng, lat} so no re-geocoding is needed.

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Radii, Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { queryIsSearchable } from '@/lib/geo-query';
import type { GeocodeResult } from '@/lib/mapbox';

type PlaceFieldProps = {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  onSelect: (place: GeocodeResult) => void;
  search: (q: string) => Promise<GeocodeResult[]>;
  placeholder?: string;
  /** When provided, shows a "Use my location" row that resolves the field from GPS. */
  onUseMyLocation?: () => Promise<void>;
};

export function PlaceField({
  label,
  value,
  onChangeText,
  onSelect,
  search,
  placeholder,
  onUseMyLocation,
}: PlaceFieldProps) {
  const colors = useTheme();
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const [locating, setLocating] = useState(false);
  const [focused, setFocused] = useState(false);
  const skipNext = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(blurTimer.current), []);

  async function handleUseMyLocation() {
    if (!onUseMyLocation || locating) return;
    setLocating(true);
    try {
      await onUseMyLocation();
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    // Skip the search triggered by setting the text after a selection.
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    if (!queryIsSearchable(value)) {
      setSuggestions([]);
      setOpen(false);
      setNoMatch(false);
      return;
    }
    let active = true;
    const t = setTimeout(async () => {
      try {
        const results = await search(value);
        if (!active) return;
        setSuggestions(results);
        setNoMatch(results.length === 0);
        setOpen(true);
      } catch {
        if (!active) return;
        setSuggestions([]);
        setOpen(false);
        setNoMatch(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [value, search]);

  function handleSelect(place: GeocodeResult) {
    skipNext.current = true;
    onChangeText(place.label);
    onSelect(place);
    setSuggestions([]);
    setOpen(false);
    setNoMatch(false);
  }

  return (
    <View style={styles.wrapper}>
      <Input
        label={label}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          clearTimeout(blurTimer.current);
          setFocused(true);
        }}
        // Delay so a tap on a suggestion row registers before the dropdown hides.
        onBlur={() => {
          blurTimer.current = setTimeout(() => setFocused(false), 150);
        }}
        placeholder={placeholder}
        autoCapitalize="none"
        style={styles.input}
      />
      {onUseMyLocation && (
        // ponytail: ghost-style nav action — Button variant="ghost" size="sm"
        <Button
          label={locating ? 'Locating…' : 'Use my location'}
          onPress={handleUseMyLocation}
          variant="ghost"
          size="sm"
          icon={<Ionicons name="locate" size={16} color={colors.accent} />}
          disabled={locating}
        />
      )}
      {focused && open && (suggestions.length > 0 || noMatch) && (
        <View style={[styles.dropdown, { backgroundColor: colors.backgroundElement }]}>
          {noMatch ? (
            <Text style={[styles.row, { color: colors.textSecondary }]}>No matches</Text>
          ) : (
            suggestions.map((s, i) => (
              // ponytail: bespoke suggestion row — keep Pressable (no label prop, complex content)
              <Pressable
                key={`${s.lng},${s.lat},${i}`}
                onPress={() => handleSelect(s)}
                style={({ pressed, hovered }: any) => [
                  styles.row,
                  hovered && { opacity: StateOpacity.hover },
                  pressed && { opacity: StateOpacity.pressed },
                ]}>
                <Text style={{ color: colors.text }} numberOfLines={1}>
                  {s.label}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.two },
  input: { height: 50, paddingHorizontal: Spacing.three, fontSize: 16 },
  dropdown: { borderRadius: Radii.md, overflow: 'hidden' },
  row: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, fontSize: 15 },
});
