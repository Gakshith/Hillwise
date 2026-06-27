import { toThreadSummary, type ThreadRow } from '@/lib/thread-summary';

const base: ThreadRow = {
  thread_id: 't1',
  ride_id: 'r1',
  kind: 'group',
  ride_title: 'Saturday hills',
  other_id: null,
  other_name: null,
  other_avatar: null,
  last_body: 'see you there',
  last_kind: 'text',
  last_at: '2026-06-27T10:00:00Z',
};

test('group thread title is the ride title', () => {
  const s = toThreadSummary(base);
  expect(s.title).toBe('Saturday hills');
  expect(s.kind).toBe('group');
  expect(s.lastPreview).toBe('see you there');
});

test('dm thread title is the counterpart name', () => {
  const s = toThreadSummary({ ...base, kind: 'dm', other_id: 'u2', other_name: 'Ada', other_avatar: 'http://x/a.jpg' });
  expect(s.title).toBe('Ada');
  expect(s.otherId).toBe('u2');
  expect(s.otherAvatar).toBe('http://x/a.jpg');
});

test('dm with no name falls back to "Rider"', () => {
  expect(toThreadSummary({ ...base, kind: 'dm', other_name: null }).title).toBe('Rider');
});

test('image last message previews as a photo label', () => {
  expect(toThreadSummary({ ...base, last_kind: 'image', last_body: 'http://x/p.jpg' }).lastPreview).toBe('📷 Photo');
});

test('no messages yet preview', () => {
  expect(toThreadSummary({ ...base, last_body: null, last_kind: null, last_at: null }).lastPreview).toBe('No messages yet');
});
