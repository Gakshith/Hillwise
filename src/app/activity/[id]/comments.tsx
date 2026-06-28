// Flat comment list + compose box for an activity.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addActivityComment, listActivityComments } from '@/lib/activity-comments';
import { useAuth } from '@/lib/auth';

export default function ActivityComments() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const { data: comments } = useQuery({
    queryKey: ['activity-comments', id],
    queryFn: () => listActivityComments(id),
    enabled: !!id,
  });

  const post = useMutation({
    mutationFn: () => addActivityComment(id, userId as string, body.trim()),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['activity-comments', id] });
    },
  });

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Comments</Text>
      <FlatList
        data={comments ?? []}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={<Text style={{ color: colors.textSecondary }}>No comments yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.comment}>
            <Text style={[styles.author, { color: colors.text }]}>{item.authorName}</Text>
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
  author: { fontWeight: '700' },
  composer: { gap: Spacing.two, paddingTop: Spacing.two },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: Spacing.two },
});
