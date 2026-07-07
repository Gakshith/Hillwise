// Card: themed surface with elevation + radius. Pressable variant lifts on hover (web).
import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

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
      accessibilityRole="button"
      style={({ pressed, hovered }: any) => [
        base,
        // ponytail: undefined && on native (hovered is always undefined), safe short-circuit
        hovered && { transform: [{ translateY: -2 }], ...Elevation.md },
        pressed && { opacity: StateOpacity.pressed },
        style,
      ]}>
      {children}
    </Pressable>
  );
}
