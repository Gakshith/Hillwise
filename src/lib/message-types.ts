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
  kind: 'text' | 'system' | 'image';
  body: string;
  imageUrl: string | null; // set when kind === 'image'
  createdAt: string;
  mine: boolean;
  senderName: string | null; // null for system messages
  senderAvatarUrl: string | null;
};
