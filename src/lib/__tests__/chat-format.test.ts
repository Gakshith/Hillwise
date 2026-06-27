import { messageRowToChat, type MessageRow } from '@/lib/chat-format';

const base: MessageRow = {
  id: 'm1', thread_id: 't1', sender_id: 'u1', kind: 'text', body: 'hi',
  created_at: '2026-06-24T00:00:00Z', profiles: { full_name: 'Alex Rider', username: 'alex' },
};

describe('messageRowToChat', () => {
  it('marks my own messages and resolves the sender name', () => {
    const m = messageRowToChat(base, 'u1');
    expect(m.mine).toBe(true);
    expect(m.senderName).toBe('Alex Rider');
  });
  it('marks others messages as not mine', () => {
    expect(messageRowToChat(base, 'someone-else').mine).toBe(false);
  });
  it('falls back to username then "A rider"', () => {
    expect(messageRowToChat({ ...base, profiles: { full_name: null, username: 'alex' } }, null).senderName).toBe('alex');
    expect(messageRowToChat({ ...base, profiles: null }, null).senderName).toBe('A rider');
  });
  it('system messages have no sender and are never mine', () => {
    const sys = messageRowToChat({ ...base, sender_id: null, kind: 'system', body: 'Alex joined', profiles: null }, 'u1');
    expect(sys.senderName).toBeNull();
    expect(sys.mine).toBe(false);
    expect(sys.kind).toBe('system');
  });
  it('maps sender avatar; text messages have no imageUrl', () => {
    const m = messageRowToChat({ ...base, profiles: { full_name: 'Ada', username: 'ada', avatar_url: 'http://x/a.jpg' } }, 'me');
    expect(m.senderAvatarUrl).toBe('http://x/a.jpg');
    expect(m.imageUrl).toBeNull();
  });
  it('image messages expose imageUrl from the row body', () => {
    const m = messageRowToChat({ ...base, kind: 'image', body: 'http://x/pic.jpg' }, 'me');
    expect(m.kind).toBe('image');
    expect(m.imageUrl).toBe('http://x/pic.jpg');
  });
});
