// Thread chat: realtime message list + composer for a ride's group or DM thread.
// New rows stream in via subscribeToThread, which just invalidates the query —
// the refetch keeps ordering/formatting consistent with the initial load.
// Layout (avatars, grouping, day dividers) comes from the pure decorateMessages.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { decorateMessages, type ChatRow } from '@/lib/chat-view';
import { getThreadMeta, listMessages, sendImageMessage, sendMessage, subscribeToThread } from '@/lib/messages';

export default function ChatThread() {
  const colors = useTheme();
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const { session } = useAuth();
  const myId = session?.user.id ?? null;
  const queryClient = useQueryClient();
  const listRef = useRef<FlatList<ChatRow>>(null);
  const [body, setBody] = useState('');

  const { data: messages, isLoading } = useQuery({
    queryKey: ['messages', threadId],
    queryFn: () => listMessages(threadId, myId),
    enabled: !!threadId,
  });

  const { data: meta } = useQuery({
    queryKey: ['thread-meta', threadId, myId],
    queryFn: () => getThreadMeta(threadId, myId),
    enabled: !!threadId,
  });

  const rows = decorateMessages(messages ?? []);

  function openProfile(senderId: string | null) {
    if (!senderId) return;
    const q = meta?.rideId ? `?rideId=${meta.rideId}` : '';
    router.push(`/user/${senderId}${q}`);
  }

  useEffect(() => {
    if (!threadId) return;
    const unsubscribe = subscribeToThread(threadId, () => {
      queryClient.invalidateQueries({ queryKey: ['messages', threadId] });
    });
    return unsubscribe;
  }, [threadId, queryClient]);

  const sendMutation = useMutation({
    mutationFn: () => sendMessage(threadId, session!.user.id, body.trim()),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['messages', threadId] });
    },
  });

  const imageMutation = useMutation({
    mutationFn: (uri: string) => sendImageMessage(threadId, session!.user.id, uri),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['messages', threadId] }),
  });

  function handleSend() {
    if (!session || !body.trim()) return;
    sendMutation.mutate();
  }

  async function handleAttach() {
    if (!session) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (result.canceled || !result.assets[0]) return;
    imageMutation.mutate(result.assets[0].uri);
  }

  function renderRow({ item }: { item: ChatRow }) {
    if (item.type === 'divider') {
      return (
        <View style={styles.dividerRow}>
          <Text
            style={[
              styles.dividerText,
              { color: colors.textSecondary, backgroundColor: colors.backgroundElement },
            ]}>
            {item.label}
          </Text>
        </View>
      );
    }

    const { msg, showName, showAvatar } = item;
    if (msg.kind === 'system') {
      return <Text style={[styles.systemText, { color: colors.textSecondary }]}>{msg.body}</Text>;
    }

    const time = new Date(msg.createdAt).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });

    return (
      <View style={[styles.row, msg.mine ? styles.rowMine : styles.rowTheirs]}>
        {!msg.mine && (
          // ponytail: avatar tap → bespoke Pressable + StateOpacity token
          <Pressable
            onPress={() => openProfile(msg.senderId)}
            accessibilityRole="button"
            accessibilityLabel={msg.senderName ? `View ${msg.senderName}` : 'View profile'}
            style={({ pressed }: any) => [styles.gutter, pressed && { opacity: StateOpacity.pressed }]}>
            {showAvatar && <Avatar url={msg.senderAvatarUrl} name={msg.senderName} size={28} />}
          </Pressable>
        )}
        <View style={styles.bubbleCol}>
          {showName && !msg.mine && (
            <Text
              onPress={() => openProfile(msg.senderId)}
              style={[styles.senderName, { color: colors.textSecondary }]}>
              {msg.senderName}
            </Text>
          )}
          <View
            style={[
              styles.bubble,
              { backgroundColor: msg.mine ? colors.accent : colors.backgroundElement },
              msg.kind === 'image' && styles.imageBubble,
            ]}>
            {msg.kind === 'image' && msg.imageUrl ? (
              <Image
                source={{ uri: msg.imageUrl }}
                style={styles.image}
                contentFit="cover"
                transition={150}
                accessibilityLabel="Shared photo"
              />
            ) : (
              <Text style={{ color: msg.mine ? colors.accentText : colors.text }}>{msg.body}</Text>
            )}
          </View>
          {item.showTail && (
            <Text
              style={[
                styles.time,
                { color: colors.textSecondary },
                msg.mine ? styles.timeMine : styles.timeTheirs,
              ]}>
              {time}
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <Screen scroll={false}>
      {meta && (
        <Text style={[styles.header, { color: colors.text, borderBottomColor: colors.border }]} numberOfLines={1}>
          {meta.title}
        </Text>
      )}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {isLoading ? (
          <Text style={{ color: colors.textSecondary }}>Loading…</Text>
        ) : rows.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={{ color: colors.textSecondary }}>No messages yet. Say hi!</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.flex}
            data={rows}
            keyExtractor={(r) => (r.type === 'divider' ? r.id : r.msg.id)}
            renderItem={renderRow}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          />
        )}

        <View style={styles.composer}>
          <Pressable accessibilityLabel="Attach photo" onPress={handleAttach} style={styles.attach}>
            <Text style={{ fontSize: 22 }}>📎</Text>
          </Pressable>
          <View style={styles.composerField}>
            <TextField label="" value={body} onChangeText={setBody} placeholder="Message" />
          </View>
          <Button
            label="Send"
            onPress={handleSend}
            disabled={sendMutation.isPending || !body.trim()}
            loading={sendMutation.isPending}
            style={styles.sendButton}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, width: '100%' },
  header: {
    ...Typography.title,
    paddingBottom: Spacing.two,
    marginBottom: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listContent: { paddingBottom: Spacing.three, width: '100%' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  systemText: {
    alignSelf: 'center',
    fontStyle: 'italic',
    textAlign: 'center',
    width: '100%',
    marginVertical: Spacing.one,
  },
  row: { flexDirection: 'row', maxWidth: '85%', gap: Spacing.one, marginBottom: 2 },
  rowMine: { alignSelf: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start' },
  gutter: { width: 28, justifyContent: 'flex-end' },
  bubbleCol: { flexShrink: 1 },
  senderName: { ...Typography.caption, marginBottom: 2, marginLeft: Spacing.two },
  // ponytail: bubble radius bespoke chat shape; Radii.lg = 16 matches the original
  bubble: { borderRadius: Radii.lg, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  imageBubble: { padding: 3 },
  // ponytail: image radius slightly less than bubble; Radii.md = 12 (was 13)
  image: { width: 200, height: 200, borderRadius: Radii.md },
  time: { ...Typography.caption, fontSize: 11, marginTop: 2 },
  timeMine: { alignSelf: 'flex-end', marginRight: Spacing.one },
  timeTheirs: { alignSelf: 'flex-start', marginLeft: Spacing.two },
  dividerRow: { alignItems: 'center', marginVertical: Spacing.two },
  dividerText: {
    ...Typography.caption,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingTop: Spacing.two,
    width: '100%',
  },
  attach: { height: 50, width: 40, alignItems: 'center', justifyContent: 'center' },
  composerField: { flex: 1 },
  sendButton: { height: 50 },
});
