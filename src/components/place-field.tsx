// PlaceField: a themed text input with as-you-type place suggestions. Cross-platform
// (uses an injected `search` — the Plan screen passes Mapbox geocode). Selecting a
// suggestion hands back the full {label, lng, lat} so no re-geocoding is needed.

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Spacing } from '@/constants/theme';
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
};

export function PlaceField({
  label,
  value,
  onChangeText,
  onSelect,
  search,
  placeholder,
}: PlaceFieldProps) {
  const colors = useTheme();
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const skipNext = useRef(false);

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
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        autoCapitalize="none"
        style={[
          styles.input,
          { backgroundColor: colors.backgroundElement, color: colors.text },
        ]}
      />
      {open && (suggestions.length > 0 || noMatch) && (
        <View style={[styles.dropdown, { backgroundColor: colors.backgroundElement }]}>
          {noMatch ? (
            <Text style={[styles.row, { color: colors.textSecondary }]}>No matches</Text>
          ) : (
            suggestions.map((s, i) => (
              <Pressable
                key={`${s.lng},${s.lat},${i}`}
                onPress={() => handleSelect(s)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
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
  label: { fontSize: 13, fontWeight: '500' },
  input: { height: 50, borderRadius: 12, paddingHorizontal: Spacing.three, fontSize: 16 },
  dropdown: { borderRadius: 12, overflow: 'hidden' },
  row: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, fontSize: 15 },
});
