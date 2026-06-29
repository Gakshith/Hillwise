import { buildExpoMessages, shouldNotify, type NotifyPrefs } from '@/lib/push-message';

const allOn: NotifyPrefs = { notify_rides: true, notify_messages: true, notify_social: true };

test('shouldNotify respects the matching preference', () => {
  expect(shouldNotify(allOn, 'rides')).toBe(true);
  expect(shouldNotify({ ...allOn, notify_messages: false }, 'messages')).toBe(false);
  expect(shouldNotify({ ...allOn, notify_social: false }, 'social')).toBe(false);
  // An unrelated pref being off does not suppress a different category.
  expect(shouldNotify({ ...allOn, notify_social: false }, 'rides')).toBe(true);
});

test('shouldNotify defaults to true when a pref is missing (opt-out model)', () => {
  expect(shouldNotify({}, 'rides')).toBe(true);
  expect(shouldNotify({ notify_rides: false }, 'messages')).toBe(true);
});

test('buildExpoMessages fans one payload out to every token', () => {
  const msgs = buildExpoMessages(['ExpoTok[a]', 'ExpoTok[b]'], {
    title: 'New ride',
    body: 'Alex joined your ride',
    data: { url: '/ride/42' },
  });
  expect(msgs).toEqual([
    { to: 'ExpoTok[a]', title: 'New ride', body: 'Alex joined your ride', data: { url: '/ride/42' }, sound: 'default' },
    { to: 'ExpoTok[b]', title: 'New ride', body: 'Alex joined your ride', data: { url: '/ride/42' }, sound: 'default' },
  ]);
});

test('buildExpoMessages returns nothing for no tokens', () => {
  expect(buildExpoMessages([], { title: 't', body: 'b' })).toEqual([]);
});
