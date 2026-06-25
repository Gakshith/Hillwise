export type ThreadKind = 'group' | 'dm';

export type MessageThread = {
  id: string;
  rideId: string;
  kind: ThreadKind;
  guestId: string | null;
};

export type ChatMessage = {
  id: string;
  threadId: string;
  senderId: string | null; // null = system
  kind: 'text' | 'system';
  body: string;
  createdAt: string;
  mine: boolean;
  senderName: string | null; // null for system messages
};
