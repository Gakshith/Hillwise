// "Continue with Apple" — matches the GoogleButton style. Render only on iOS.
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AppleButton({ onPress, loading }: { onPress: () => void; loading?: boolean }) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Apple"
      onPress={onPress}
      disabled={loading}
      style={[styles.btn, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          <Ionicons name="logo-apple" size={18} color={colors.text} />
          <Text style={[styles.label, { color: colors.text }]}>Continue with Apple</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 50,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    width: '100%',
  },
  label: { fontSize: 16, fontWeight: '600' },
});
