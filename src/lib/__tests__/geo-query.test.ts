import { queryIsSearchable } from '@/lib/geo-query';

describe('queryIsSearchable', () => {
  it('requires at least 3 non-whitespace characters', () => {
    expect(queryIsSearchable('')).toBe(false);
    expect(queryIsSearchable('ab')).toBe(false);
    expect(queryIsSearchable('  ab ')).toBe(false);
    expect(queryIsSearchable('sfo')).toBe(true);
    expect(queryIsSearchable('  twin peaks ')).toBe(true);
  });
});
