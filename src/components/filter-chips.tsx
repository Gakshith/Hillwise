// Explore filter chip bar. Each chip (except Plan New) toggles an inline panel that
// edits the filter draft and emits onChange. Inline panels work identically on web
// and mobile (no popover/Modal platform split). ponytail: presets, not free sliders.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { ExploreFilters } from '@/lib/explore';
import type { Difficulty } from '@/lib/difficulty';
import type { Vehicle } from '@/lib/types';

type ChipKey = 'radius' | 'distance' | 'difficulty' | 'type' | 'elevation' | 'surface';

const DIFFICULTIES: Difficulty[] = ['Easy', 'Moderate', 'Hard'];
const VEHICLES: Vehicle[] = ['bike', 'ebike', 'scooter', 'walk'];
const SURFACES = ['paved', 'gravel', 'mixed'];
const RADII = [5, 10, 19, 25, 50];
const DISTANCE_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Any' },
  { label: '< 5 mi', max: 5 },
  { label: '5–12 mi', min: 5, max: 12 },
  { label: '> 12 mi', min: 12 },
];
const ELEV_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Any' },
  { label: '< 500 ft', max: 500 },
  { label: '500–1500 ft', min: 500, max: 1500 },
  { label: '> 1500 ft', min: 1500 },
];

export function FilterChips({
  radiusMi,
  filters,
  onChange,
  onPlanNew,
}: {
  radiusMi: number;
  filters: ExploreFilters;
  onChange: (next: { radiusMi: number; filters: ExploreFilters }) => void;
  onPlanNew: () => void;
}) {
  const colors = useTheme();
  const [open, setOpen] = useState<ChipKey | null>(null);

  const set = (f: Partial<ExploreFilters>) => onChange({ radiusMi, filters: { ...filters, ...f } });
  const toggle = <T,>(arr: T[] | undefined, v: T): T[] | undefined => {
    const next = (arr ?? []).includes(v) ? (arr ?? []).filter((x) => x !== v) : [...(arr ?? []), v];
    return next.length ? next : undefined;
  };

  const active = (k: ChipKey): boolean => {
    switch (k) {
      case 'radius':
        return radiusMi !== 19;
      case 'distance':
        return filters.minDistanceMi != null || filters.maxDistanceMi != null;
      case 'difficulty':
        return !!filters.difficulty?.length;
      case 'type':
        return !!filters.vehicle?.length;
      case 'elevation':
        return filters.minAscentFt != null || filters.maxAscentFt != null;
      case 'surface':
        return !!filters.surface?.length;
    }
  };

  const Chip = ({ k, label }: { k: ChipKey; label: string }) => (
    <Pressable
      onPress={() => setOpen(open === k ? null : k)}
      style={[
        styles.chip,
        { borderColor: colors.border ?? '#ddd', backgroundColor: colors.backgroundElement },
        active(k) && { backgroundColor: colors.accent, borderColor: colors.accent },
      ]}>
      <Text style={{ color: active(k) ? '#fff' : colors.text, fontWeight: '600', fontSize: 13 }}>
        {label}
      </Text>
    </Pressable>
  );

  const Toggle = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
    <Pressable
      onPress={onPress}
      style={[
        styles.opt,
        { borderColor: colors.border ?? '#ddd' },
        on && { backgroundColor: colors.accent, borderColor: colors.accent },
      ]}>
      <Text style={{ color: on ? '#fff' : colors.text, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip k="radius" label={`within ${radiusMi} mi`} />
        <Chip k="distance" label="Distance/Duration" />
        <Chip k="difficulty" label="Difficulty" />
        <Chip k="type" label="Type" />
        <Chip k="elevation" label="Elevation" />
        <Chip k="surface" label="Surface" />
        <Pressable onPress={onPlanNew} style={[styles.chip, { backgroundColor: colors.accent }]}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>+ Plan New</Text>
        </Pressable>
      </ScrollView>

      {open && (
        <View style={[styles.panel, { backgroundColor: colors.backgroundElement, borderColor: colors.border ?? '#ddd' }]}>
          {open === 'radius' &&
            RADII.map((r) => (
              <Toggle key={r} label={`${r} mi`} on={radiusMi === r} onPress={() => onChange({ radiusMi: r, filters })} />
            ))}
          {open === 'difficulty' &&
            DIFFICULTIES.map((d) => (
              <Toggle
                key={d}
                label={d}
                on={!!filters.difficulty?.includes(d)}
                onPress={() => set({ difficulty: toggle(filters.difficulty, d) })}
              />
            ))}
          {open === 'type' &&
            VEHICLES.map((v) => (
              <Toggle
                key={v}
                label={v}
                on={!!filters.vehicle?.includes(v)}
                onPress={() => set({ vehicle: toggle(filters.vehicle, v) })}
              />
            ))}
          {open === 'surface' &&
            SURFACES.map((s) => (
              <Toggle
                key={s}
                label={s}
                on={!!filters.surface?.includes(s)}
                onPress={() => set({ surface: toggle(filters.surface, s) })}
              />
            ))}
          {open === 'distance' &&
            DISTANCE_PRESETS.map((p) => (
              <Toggle
                key={p.label}
                label={p.label}
                on={filters.minDistanceMi === p.min && filters.maxDistanceMi === p.max}
                onPress={() => set({ minDistanceMi: p.min, maxDistanceMi: p.max })}
              />
            ))}
          {open === 'elevation' &&
            ELEV_PRESETS.map((p) => (
              <Toggle
                key={p.label}
                label={p.label}
                on={filters.minAscentFt === p.min && filters.maxAscentFt === p.max}
                onPress={() => set({ minAscentFt: p.min, maxAscentFt: p.max })}
              />
            ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 4, paddingRight: 8 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  panel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
  },
  opt: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
});
