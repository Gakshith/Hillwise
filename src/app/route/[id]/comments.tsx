// Flat comment list + compose box for a route.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { addRouteComment, deleteRouteComment, listRouteComments } from '@/lib/route-comments';

export default function RouteComments() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const { data: comments } = useQuery({
    queryKey: ['route-comments', id],
    queryFn: () => listRouteComments(id),
    enabled: !!id,
  });

  const post = useMutation({
    mutationFn: () => addRouteComment(id, userId as string, body.trim()),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['route-comments', id] });
    },
  });

  const remove = useMutation({
    mutationFn: (commentId: string) => deleteRouteComment(commentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['route-comments', id] }),
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Comments</Text>

      <FlatList
        data={comments ?? []}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={
          <Text style={{ color: colors.textSecondary }}>No comments yet. Start the conversation.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.comment}>
            <View style={styles.commentHead}>
              <Text style={[styles.author, { color: colors.text }]}>{item.authorName}</Text>
              {item.userId === userId && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete comment"
                  onPress={() => remove.mutate(item.id)}>
                  <Text style={{ color: colors.textSecondary }}>Delete</Text>
                </Pressable>
              )}
            </View>
            <Text style={{ color: colors.text }}>{item.body}</Text>
          </View>
        )}
        style={styles.list}
      />

      {userId && (
        <View style={styles.composer}>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Add a comment…"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          <Button label="Post" onPress={() => body.trim() && post.mutate()} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '700', marginBottom: Spacing.two },
  list: { flex: 1 },
  comment: { paddingVertical: Spacing.two, gap: 2 },
  commentHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  author: { fontWeight: '700' },
  composer: { gap: Spacing.two, paddingTop: Spacing.two },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: Spacing.two },
});
