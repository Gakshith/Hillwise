// Social action row for a route: Comment (open comments), Save (bookmark — visitors
// only), Share (public link). Mirror of ride-actions.tsx.
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Alert, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setRouteShared } from '@/lib/routes';
import { bookmarkRoute, isRouteBookmarked, unbookmarkRoute } from '@/lib/saved-route-bookmarks';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

async function shareLink(routeId: string, title: string) {
  const url = Linking.createURL(`/route/${routeId}`);
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav?.share) await nav.share({ title, url }).catch(() => {});
    else if (nav?.clipboard) {
      await nav.clipboard.writeText(url);
      notify('Link copied', url);
    }
    return;
  }
  await Share.share({ message: `${title} — ${url}`, url });
}

export function RouteActions({ routeId, title, ownerId }: { routeId: string; title: string; ownerId: string }) {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const isOwner = !!userId && userId === ownerId;
  const queryClient = useQueryClient();

  const { data: saved } = useQuery({
    queryKey: ['route-bookmarked', routeId, userId],
    queryFn: () => isRouteBookmarked(userId as string, routeId),
    enabled: !!userId && !isOwner,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      saved ? unbookmarkRoute(userId as string, routeId) : bookmarkRoute(userId as string, routeId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['route-bookmarked', routeId, userId] }),
  });

  const shareMutation = useMutation({
    mutationFn: async () => {
      if (isOwner) await setRouteShared(routeId);
      await shareLink(routeId, title);
    },
    onError: (err) => notify('Could not share', (err as Error).message),
  });

  // ponytail: icon+label social action — bespoke row, Pressable + tokens (no labeled Button)
  const action = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    active = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed, hovered }: any) => [
        styles.btn,
        hovered && { opacity: StateOpacity.hover },
        pressed && { opacity: StateOpacity.pressed },
      ]}>
      <Ionicons name={icon} size={20} color={active ? colors.accent : colors.textSecondary} />
      <Text style={[styles.label, { color: active ? colors.accent : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      {action('chatbubble-outline', 'Comment', () => router.push(`/route/${routeId}/comments`))}
      {!isOwner &&
        action(
          saved ? 'bookmark' : 'bookmark-outline',
          saved ? 'Saved' : 'Save',
          () => userId && saveMutation.mutate(),
          !!saved,
        )}
      {action('share-outline', 'Share', () => shareMutation.mutate())}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two, borderRadius: Radii.sm },
  label: { ...Typography.label, fontSize: 14 },
});
