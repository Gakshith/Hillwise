import { decorateMessages, formatDayDivider, type ChatRow } from '@/lib/chat-view';
import type { ChatMessage } from '@/lib/message-types';

function msg(over: Partial<ChatMessage>): ChatMessage {
  return {
    id: Math.random().toString(),
    threadId: 't',
    senderId: 'u1',
    kind: 'text',
    body: 'x',
    imageUrl: null,
    createdAt: '2026-06-26T10:00:00Z',
    mine: false,
    senderName: 'Ada',
    senderAvatarUrl: null,
    ...over,
  };
}

const NOW = new Date('2026-06-26T12:00:00Z');
const messageRows = (rows: ChatRow[]) =>
  rows.filter((r): r is Extract<ChatRow, { type: 'message' }> => r.type === 'message');

test('inserts a divider before the first message', () => {
  const rows = decorateMessages([msg({ id: 'a' })], NOW);
  expect(rows[0].type).toBe('divider');
  expect(rows[1]).toMatchObject({ type: 'message', showName: true });
});

test('groups a same-sender run: name only on first, tail only on last', () => {
  const rows = messageRows(
    decorateMessages(
      [
        msg({ id: 'a', createdAt: '2026-06-26T10:00:00Z' }),
        msg({ id: 'b', createdAt: '2026-06-26T10:01:00Z' }),
      ],
      NOW,
    ),
  );
  expect(rows[0].showName).toBe(true);
  expect(rows[0].showTail).toBe(false);
  expect(rows[1].showName).toBe(false);
  expect(rows[1].showTail).toBe(true);
});

test('my messages never show name or avatar', () => {
  const m = messageRows(decorateMessages([msg({ id: 'a', mine: true })], NOW))[0];
  expect(m.showName).toBe(false);
  expect(m.showAvatar).toBe(false);
});

test('new calendar day inserts a divider between messages', () => {
  const rows = decorateMessages(
    [
      msg({ id: 'a', createdAt: '2026-06-25T10:00:00Z' }),
      msg({ id: 'b', createdAt: '2026-06-26T10:00:00Z' }),
    ],
    NOW,
  );
  expect(rows.filter((r) => r.type === 'divider').length).toBe(2);
});

test('formatDayDivider: today / yesterday / older', () => {
  expect(formatDayDivider('2026-06-26T09:00:00Z', NOW)).toBe('Today');
  expect(formatDayDivider('2026-06-25T09:00:00Z', NOW)).toBe('Yesterday');
  expect(formatDayDivider('2026-06-20T09:00:00Z', NOW)).toMatch(/Jun 20/);
});
