// Social action row for a ride: Comment (open group chat), Save (bookmark), Share.
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Alert, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Spacing, StateOpacity } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getGroupThread } from '@/lib/messages';
import { isRideSaved, saveRide, unsaveRide } from '@/lib/saved-rides';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

async function shareRide(rideId: string, title: string) {
  const url = Linking.createURL(`/join/${rideId}`); // invite teaser — lands for logged-out invitees
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav?.share) {
      await nav.share({ title, url }).catch(() => {});
    } else if (nav?.clipboard) {
      await nav.clipboard.writeText(url);
      notify('Link copied', url);
    }
    return;
  }
  await Share.share({ message: `${title} — ${url}`, url });
}

export function RideActions({ rideId, title }: { rideId: string; title: string }) {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const { data: saved } = useQuery({
    queryKey: ['ride-saved', rideId, userId],
    queryFn: () => isRideSaved(userId as string, rideId),
    enabled: !!userId,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      saved ? unsaveRide(userId as string, rideId) : saveRide(userId as string, rideId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ride-saved', rideId, userId] }),
  });

  const commentMutation = useMutation({
    mutationFn: () => getGroupThread(rideId),
    onSuccess: (thread) =>
      thread ? router.push(`/chat/${thread.id}`) : notify('Chat unavailable', 'No group chat yet.'),
    onError: (err) => notify('Could not open chat', (err as Error).message),
  });

  const action = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    active = false,
  ) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }: any) => [styles.btn, pressed && { opacity: StateOpacity.pressed }]}>
      <Ionicons name={icon} size={20} color={active ? colors.accent : colors.textSecondary} />
      <Text style={[styles.label, { color: active ? colors.accent : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      {action('chatbubble-outline', 'Comment', () => commentMutation.mutate())}
      {action(
        saved ? 'bookmark' : 'bookmark-outline',
        saved ? 'Saved' : 'Save',
        () => userId && saveMutation.mutate(),
        !!saved,
      )}
      {action('share-outline', 'Share', () => void shareRide(rideId, title))}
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
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two },
  label: { fontSize: 14, fontWeight: '600' },
});
