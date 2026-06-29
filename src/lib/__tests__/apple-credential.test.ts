import { identityTokenFrom } from '@/lib/apple-credential';

test('returns the identity token when present', () => {
  expect(identityTokenFrom({ identityToken: 'tok_123' })).toBe('tok_123');
});

test('throws when the credential has no identity token', () => {
  expect(() => identityTokenFrom({ identityToken: null })).toThrow();
  expect(() => identityTokenFrom({})).toThrow();
  expect(() => identityTokenFrom({ identityToken: '' })).toThrow();
});
