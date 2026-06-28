import { timeAgo } from '@/lib/time-ago';

const NOW = Date.parse('2026-06-28T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('timeAgo', () => {
  it('formats common ranges', () => {
    expect(timeAgo(ago(10_000), NOW)).toBe('just now');
    expect(timeAgo(ago(5 * 60_000), NOW)).toBe('5 min ago');
    expect(timeAgo(ago(3 * 3_600_000), NOW)).toBe('3 h ago');
    expect(timeAgo(ago(7 * 86_400_000), NOW)).toBe('7 days ago');
    expect(timeAgo(ago(21 * 86_400_000), NOW)).toBe('3 weeks ago');
  });
});
