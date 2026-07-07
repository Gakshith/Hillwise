// Support — how to reach the Hillwise team.
import { Ionicons } from '@expo/vector-icons';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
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

      <Card onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} style={styles.cardRow}>
        <Ionicons name="mail-outline" size={22} color={colors.accent} />
        <View>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Email support</Text>
          <Text style={[styles.cardSub, { color: colors.textSecondary }]}>{SUPPORT_EMAIL}</Text>
        </View>
      </Card>

      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Include your device and a short description of what happened so we can sort it quickly.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  // Card handles padding/radius/elevation; we only override the row layout
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 14 },
});
