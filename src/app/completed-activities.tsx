// Completed activities — finished rides. Ride tracking isn't built yet, so this
// shows an empty state until activity recording lands.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function CompletedActivities() {
  const colors = useTheme();
  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Completed activities</Text>
      <View style={styles.empty}>
        <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
        <Text style={[styles.title, { color: colors.text }]}>No activities yet</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Rides you finish will show up here with distance, climb, and effort. Ride tracking is
          coming soon.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  title: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
});
