// Thread chat: realtime message list + composer for a ride's group or DM thread.
// New rows stream in via subscribeToThread, which just invalidates the query —
// the refetch keeps ordering/formatting consistent with the initial load.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { listMessages, sendMessage, subscribeToThread } from '@/lib/messages';
import type { ChatMessage } from '@/lib/message-types';

export default function ChatThread() {
  const colors = useTheme();
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const { session } = useAuth();
  const myId = session?.user.id ?? null;
  const queryClient = useQueryClient();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [body, setBody] = useState('');

  const { data: messages, isLoading } = useQuery({
    queryKey: ['messages', threadId],
    queryFn: () => listMessages(threadId, myId),
    enabled: !!threadId,
  });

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

  function handleSend() {
    if (!session || !body.trim()) return;
    sendMutation.mutate();
  }

  function renderItem({ item }: { item: ChatMessage }) {
    if (item.kind === 'system') {
      return (
        <Text style={[styles.systemText, { color: colors.textSecondary }]}>{item.body}</Text>
      );
    }

    return (
      <View style={[styles.bubbleRow, item.mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        {!item.mine && item.senderName && (
          <Text style={[styles.senderName, { color: colors.textSecondary }]}>
            {item.senderName}
          </Text>
        )}
        <View
          style={[
            styles.bubble,
            { backgroundColor: item.mine ? colors.accent : colors.backgroundElement },
          ]}>
          <Text style={{ color: item.mine ? colors.accentText : colors.text }}>{item.body}</Text>
        </View>
      </View>
    );
  }

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {isLoading ? (
          <Text style={{ color: colors.textSecondary }}>Loading…</Text>
        ) : !messages || messages.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={{ color: colors.textSecondary }}>No messages yet. Say hi!</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.flex}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          />
        )}

        <View style={styles.composer}>
          <View style={styles.composerField}>
            <TextField
              label=""
              value={body}
              onChangeText={setBody}
              placeholder="Message"
            />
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
  listContent: { gap: Spacing.three, paddingBottom: Spacing.three, width: '100%' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  systemText: {
    alignSelf: 'center',
    fontStyle: 'italic',
    textAlign: 'center',
    width: '100%',
  },
  bubbleRow: { maxWidth: '80%' },
  bubbleRowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubbleRowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  senderName: { fontSize: 12, marginBottom: Spacing.half, marginLeft: Spacing.two },
  bubble: { borderRadius: 16, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingTop: Spacing.two,
    width: '100%',
  },
  composerField: { flex: 1 },
  sendButton: { height: 50 },
});
