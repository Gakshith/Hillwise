// Messages tab: every thread the user is in — ride group chats and direct
// messages — newest activity first. Tap to open.
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { listMyThreads } from '@/lib/messages';
import type { ThreadSummary } from '@/lib/thread-summary';

function relativeTime(iso: string | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function Messages() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data: threads, isLoading } = useQuery({
    queryKey: ['my-threads', userId],
    queryFn: () => listMyThreads(userId as string),
    enabled: !!userId,
  });

  function renderRow({ item }: { item: ThreadSummary }) {
    return (
      <Card
        onPress={() => router.push(`/chat/${item.threadId}`)}
        elevation="sm"
        style={styles.row}>
        {item.kind === 'dm' ? (
          <Avatar url={item.otherAvatar} name={item.title} size={48} />
        ) : (
          <View style={[styles.groupIcon, { backgroundColor: colors.backgroundElement }]}>
            <Ionicons name="people" size={22} color={colors.textSecondary} />
          </View>
        )}
        <View style={styles.body}>
          <View style={styles.line}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.time, { color: colors.textSecondary }]}>
              {relativeTime(item.lastAt)}
            </Text>
          </View>
          <Text style={[styles.preview, { color: colors.textSecondary }]} numberOfLines={1}>
            {item.lastPreview}
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Screen scroll={false}>
      <Text style={[styles.heading, { color: colors.text }]}>Messages</Text>
      {isLoading ? (
        <Text style={{ color: colors.textSecondary }}>Loading…</Text>
      ) : !threads || threads.length === 0 ? (
        <View style={styles.empty}>
          <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
            No conversations yet. Join a ride and say hi in its chat, or message another rider
            from their profile.
          </Text>
        </View>
      ) : (
        <FlatList
          data={threads}
          keyExtractor={(t) => t.threadId}
          renderItem={renderRow}
          contentContainerStyle={styles.list}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, marginBottom: Spacing.two },
  list: { gap: Spacing.one },
  // ponytail: Card supplies padding+bg+radius; row overrides layout only
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two },
  groupIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  title: { ...Typography.label, flexShrink: 1 },
  time: { ...Typography.caption },
  preview: { ...Typography.body, fontSize: 14 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.four },
});
