// VehiclePicker: a horizontal row of pressable chips for choosing a Vehicle.

import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { VEHICLE_OPTIONS } from '@/lib/vehicles';
import type { Vehicle } from '@/lib/types';


type VehiclePickerProps = {
  value: Vehicle;
  onChange: (v: Vehicle) => void;
};

export function VehiclePicker({ value, onChange }: VehiclePickerProps) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      {VEHICLE_OPTIONS.map((option) => {
        const selected = option.value === value;
        const color = selected ? '#ffffff' : theme.text;

        // ponytail: icon+text pill — Chip primitive is label-only; keep Pressable, tokenize
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed, hovered }: any) => [
              styles.chip,
              {
                backgroundColor: selected ? theme.accent : theme.backgroundElement,
              },
              hovered && { opacity: StateOpacity.hover },
              pressed && { opacity: StateOpacity.pressed },
            ]}>
            <Ionicons name={option.icon as never} size={18} color={color} />
            <Text style={[styles.label, { color }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.pill,
  },
  label: {
    ...Typography.label,
  },
});
