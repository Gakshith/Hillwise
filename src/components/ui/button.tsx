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
  accessibilityLabel?: string;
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
  accessibilityLabel,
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
      accessibilityLabel={accessibilityLabel ?? label}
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
