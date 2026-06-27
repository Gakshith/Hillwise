import { supabase } from '@/lib/supabase';
import { messageRowToChat, type MessageRow } from '@/lib/chat-format';
import type { ChatMessage, MessageThread } from '@/lib/message-types';
import { toThreadSummary, type ThreadRow, type ThreadSummary } from '@/lib/thread-summary';

/** The ride's group thread (auto-created with the ride), or null. */
export async function getGroupThread(rideId: string): Promise<MessageThread | null> {
  const { data, error } = await supabase
    .from('message_threads')
    .select('id, ride_id, kind, guest_id')
    .eq('ride_id', rideId).eq('kind', 'group').maybeSingle();
  if (error) throw error;
  return data
    ? { id: data.id, rideId: data.ride_id, kind: 'group', guestId: data.guest_id }
    : null;
}

/** Open (creating if needed) the DM thread between the caller and another rider in a ride. */
export async function getOrCreateDm(rideId: string, otherUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc('get_or_create_dm', {
    p_ride_id: rideId,
    p_other: otherUserId,
  });
  if (error) throw error;
  return data as string;
}

/** Thread metadata for the chat header: ride id, kind, and a display title
 *  (group → ride title; DM → the other rider's name). */
export async function getThreadMeta(
  threadId: string,
  myId: string | null,
): Promise<{ rideId: string; kind: 'group' | 'dm'; title: string }> {
  const { data, error } = await supabase
    .from('message_threads')
    .select('ride_id, kind, guest_id, recipient_id, rides(title)')
    .eq('id', threadId)
    .single();
  if (error) throw error;
  const row = data as unknown as {
    ride_id: string;
    kind: 'group' | 'dm';
    guest_id: string | null;
    recipient_id: string | null;
    rides: { title: string } | null;
  };
  if (row.kind === 'group') {
    return { rideId: row.ride_id, kind: 'group', title: row.rides?.title ?? 'Ride chat' };
  }
  const otherId = row.guest_id === myId ? row.recipient_id : row.guest_id;
  let title = 'Direct message';
  if (otherId) {
    const { data: p } = await supabase
      .from('profiles')
      .select('full_name, username')
      .eq('id', otherId)
      .maybeSingle();
    title = p?.full_name || p?.username || 'Rider';
  }
  return { rideId: row.ride_id, kind: 'dm', title };
}

/** All threads (group + DM) the signed-in user can see, newest activity first. */
export async function listMyThreads(_userId: string): Promise<ThreadSummary[]> {
  const { data, error } = await supabase.rpc('list_my_threads');
  if (error) throw error;
  return (data as ThreadRow[]).map(toThreadSummary);
}

export async function listMessages(threadId: string, myId: string | null): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, thread_id, sender_id, kind, body, created_at, profiles(full_name, username, avatar_url)')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data as unknown as MessageRow[]).map((r) => messageRowToChat(r, myId));
}

export async function sendMessage(threadId: string, senderId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .insert({ thread_id: threadId, sender_id: senderId, kind: 'text', body });
  if (error) throw error;
}

/** Upload a picked image to chat-images/{threadId}/{ts}.jpg and post it as an image message. */
export async function sendImageMessage(threadId: string, senderId: string, uri: string): Promise<void> {
  const res = await fetch(uri);
  const blob = await res.blob();
  const path = `${threadId}/${Date.now()}.jpg`;
  const { error: upErr } = await supabase.storage
    .from('chat-images')
    .upload(path, blob, { contentType: blob.type || 'image/jpeg' });
  if (upErr) throw upErr;
  const { data } = supabase.storage.from('chat-images').getPublicUrl(path);
  const { error } = await supabase
    .from('messages')
    .insert({ thread_id: threadId, sender_id: senderId, kind: 'image', body: data.publicUrl });
  if (error) throw error;
}

/** Subscribe to new messages on a thread. Returns an unsubscribe fn. RLS still
 *  applies, so only accessible threads stream. */
export function subscribeToThread(threadId: string, onInsert: () => void): () => void {
  const channel = supabase
    .channel(`thread:${threadId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `thread_id=eq.${threadId}` },
      () => onInsert(),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
