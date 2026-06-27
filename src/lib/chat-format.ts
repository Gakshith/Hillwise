// Pure mapping from a Supabase message row to a view-model ChatMessage.
import type { ChatMessage } from '@/lib/message-types';

export type MessageRow = {
  id: string;
  thread_id: string;
  sender_id: string | null;
  kind: 'text' | 'system' | 'image';
  body: string;
  created_at: string;
  profiles?: { full_name: string | null; username: string | null; avatar_url?: string | null } | null;
};

export function messageRowToChat(row: MessageRow, myId: string | null): ChatMessage {
  const senderName = row.sender_id
    ? row.profiles?.full_name || row.profiles?.username || 'A rider'
    : null;
  return {
    id: row.id,
    threadId: row.thread_id,
    senderId: row.sender_id,
    kind: row.kind,
    body: row.body,
    imageUrl: row.kind === 'image' ? row.body : null,
    createdAt: row.created_at,
    mine: !!myId && row.sender_id === myId,
    senderName,
    senderAvatarUrl: row.profiles?.avatar_url ?? null,
  };
}
