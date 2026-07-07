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
