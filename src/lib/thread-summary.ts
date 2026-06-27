// Pure mapping from a list_my_threads() row to an inbox view-model. Unit-tested.

export type ThreadRow = {
  thread_id: string;
  ride_id: string;
  kind: 'group' | 'dm';
  ride_title: string;
  other_id: string | null;
  other_name: string | null;
  other_avatar: string | null;
  last_body: string | null;
  last_kind: 'text' | 'system' | 'image' | null;
  last_at: string | null;
};

export type ThreadSummary = {
  threadId: string;
  rideId: string;
  kind: 'group' | 'dm';
  title: string;
  otherId: string | null;
  otherAvatar: string | null;
  lastPreview: string;
  lastAt: string | null;
};

export function toThreadSummary(row: ThreadRow): ThreadSummary {
  const title = row.kind === 'dm' ? row.other_name || 'Rider' : row.ride_title;
  const lastPreview =
    row.last_kind === 'image' ? '📷 Photo' : row.last_body || 'No messages yet';
  return {
    threadId: row.thread_id,
    rideId: row.ride_id,
    kind: row.kind,
    title,
    otherId: row.other_id,
    otherAvatar: row.other_avatar,
    lastPreview,
    lastAt: row.last_at,
  };
}
