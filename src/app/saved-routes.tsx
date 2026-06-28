// Saved routes — the rider's saved route plans. (Also surfaced on the Profile tab;
// this is the dedicated entry from the account menu.)
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { bucketColor } from '@/lib/route-summary';
import { listBookmarkedRoutes, listSavedRoutes } from '@/lib/routes';
import { savedRouteSummary, type SavedRoute } from '@/lib/saved-route-view';

export default function SavedRoutesScreen() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: routes, isLoading } = useQuery({
    queryKey: ['saved-routes', userId],
    queryFn: () => listSavedRoutes(userId as string),
    enabled: !!userId,
  });

  const { data: bookmarked } = useQuery({
    queryKey: ['bookmarked-routes', userId],
    queryFn: () => listBookmarkedRoutes(userId as string),
    enabled: !!userId,
  });

  const renderRouteCard = (row: SavedRoute) => {
    const s = savedRouteSummary(row);
    return (
      <Link key={row.id} href={{ pathname: '/route/[id]', params: { id: row.id } }} asChild>
        <Pressable
          style={({ pressed }) => [
            styles.routeCard,
            { backgroundColor: colors.backgroundElement },
            pressed && { opacity: 0.7 },
          ]}>
          <Text style={[styles.routeTitle, { color: colors.text }]}>{s.title}</Text>
          <View style={styles.routeMeta}>
            <View style={[styles.pill, { backgroundColor: bucketColor(s.bucket) }]}>
              <Text style={styles.pillText}>{s.bucket}</Text>
            </View>
            <Text style={{ color: colors.textSecondary }}>{s.stat}</Text>
          </View>
        </Pressable>
      </Link>
    );
  };

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Saved routes</Text>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!routes || routes.length === 0) && (
        <Text style={{ color: colors.textSecondary }}>
          No saved routes yet. Plan a ride and tap “Save route”.
        </Text>
      )}

      <View style={styles.list}>{routes?.map(renderRouteCard)}</View>

      {bookmarked && bookmarked.length > 0 && (
        <>
          <Text style={[styles.heading, styles.sectionGap, { color: colors.text }]}>
            Saved from others
          </Text>
          <View style={styles.list}>{bookmarked.map(renderRouteCard)}</View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  sectionGap: { marginTop: Spacing.three },
  list: { gap: Spacing.two },
  routeCard: { borderRadius: 14, padding: Spacing.three, gap: Spacing.two },
  routeTitle: { fontSize: 16, fontWeight: '600' },
  routeMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pill: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  pillText: { color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
});
