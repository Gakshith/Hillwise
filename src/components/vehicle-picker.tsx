// VehiclePicker: a horizontal row of pressable chips for choosing a Vehicle.

import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { VEHICLE_OPTIONS } from '@/lib/vehicles';
import type { Vehicle } from '@/lib/types';

const ACCENT = '#208AEF';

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

        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.chip,
              {
                backgroundColor: selected
                  ? ACCENT
                  : theme.backgroundElement,
              },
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
    borderRadius: 999,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
