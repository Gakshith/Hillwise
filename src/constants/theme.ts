/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import type { TextStyle, ViewStyle } from 'react-native';
import { Platform } from 'react-native';

// Outdoorsy / energetic palette: warm orange brand accent on softened,
// slightly-warm neutrals (not pure black/white) for a premium adventure feel.
export const Colors = {
  light: {
    text: '#10140F',
    background: '#F6F7F3', // warm off-white
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E9ECE3',
    textSecondary: '#5C6258',
    accent: '#EA580C', // energetic orange
    accentText: '#FFFFFF',
    border: '#E4E7DE',
    danger: '#DC2626', // destructive actions (delete account, etc.)
  },
  dark: {
    text: '#F4F6F1',
    background: '#0E1310', // deep near-black, faint warmth
    backgroundElement: '#19201B',
    backgroundSelected: '#26302A',
    textSecondary: '#9BA298',
    accent: '#F97316', // brighter orange for dark surfaces
    accentText: '#FFFFFF',
    border: 'rgba(255,255,255,0.08)',
    danger: '#F87171', // destructive actions on dark surfaces
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

export const Radii = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const Elevation = {
  sm: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
    android: { elevation: 2 },
    web: { boxShadow: '0 1px 3px rgba(0,0,0,0.08)' } as ViewStyle,
    default: {},
  })!,
  md: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 6 },
    web: { boxShadow: '0 4px 16px rgba(0,0,0,0.12)' } as ViewStyle,
    default: {},
  })!,
  lg: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 12 },
    web: { boxShadow: '0 8px 32px rgba(0,0,0,0.16)' } as ViewStyle,
    default: {},
  })!,
} as const;

export const Typography = {
  h1: { fontSize: 32, lineHeight: 38, fontWeight: '800' },
  h2: { fontSize: 24, lineHeight: 30, fontWeight: '800' },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} as const satisfies Record<string, TextStyle>;

export const StateOpacity = { hover: 0.92, pressed: 0.85, disabled: 0.5 } as const;
