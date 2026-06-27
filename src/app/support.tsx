// Support — how to reach the Hillwise team.
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SUPPORT_EMAIL = 'support@hillwise.app';

export default function Support() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Support</Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Hit a bug or have a question? We’re happy to help.
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
        style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
        <Ionicons name="mail-outline" size={22} color={colors.accent} />
        <View>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Email support</Text>
          <Text style={[styles.cardSub, { color: colors.textSecondary }]}>{SUPPORT_EMAIL}</Text>
        </View>
      </Pressable>

      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Include your device and a short description of what happened so we can sort it quickly.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 14,
    padding: Spacing.three,
  },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 14 },
});
