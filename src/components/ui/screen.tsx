// Screen: a themed, safe-area-aware page container with a centered max-width
// column so layouts read well on phones and on wide web/desktop viewports.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  children: ReactNode;
  /** Use a non-scrolling container (e.g. for centered auth forms). */
  scroll?: boolean;
  center?: boolean;
};

export function Screen({ children, scroll = true, center = false }: ScreenProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const pad = {
    paddingTop: insets.top + Spacing.three,
    paddingBottom: insets.bottom + Spacing.four,
  };

  const inner = (
    <View style={[styles.column, center && styles.center]}>{children}</View>
  );

  if (!scroll) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }, pad]}>
        {inner}
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.scrollContent, pad]}>
      {inner}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: Spacing.three },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  center: { flex: 1, justifyContent: 'center' },
});
