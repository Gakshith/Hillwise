import { extractCode } from '@/lib/oauth-url';

test('pulls the code from a redirect query', () => {
  expect(extractCode('hillwise://?code=abc123')).toBe('abc123');
  expect(extractCode('https://app.test/?foo=1&code=xy_z&bar=2')).toBe('xy_z');
});

test('handles code in the URL fragment', () => {
  expect(extractCode('hillwise://#code=frag99')).toBe('frag99');
});

test('url-decodes the code', () => {
  expect(extractCode('hillwise://?code=a%2Fb%2Bc')).toBe('a/b+c');
});

test('returns null when there is no code', () => {
  expect(extractCode('hillwise://?error=access_denied')).toBeNull();
  expect(extractCode('hillwise://')).toBeNull();
});
