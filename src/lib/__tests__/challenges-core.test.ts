import { progressPercent, rankParticipants, formatTarget } from '@/lib/challenges-core';

test('progressPercent clamps to 0..100', () => {
  expect(progressPercent(0, 100)).toBe(0);
  expect(progressPercent(50, 100)).toBe(50);
  expect(progressPercent(150, 100)).toBe(100);
  expect(progressPercent(5, 0)).toBe(0); // guard divide-by-zero
});

test('rankParticipants sorts by progress desc and assigns 1-based rank', () => {
  const ranked = rankParticipants([
    { userId: 'a', progress: 10 },
    { userId: 'b', progress: 90 },
    { userId: 'c', progress: 50 },
  ]);
  expect(ranked.map((r) => [r.userId, r.rank])).toEqual([
    ['b', 1],
    ['c', 2],
    ['a', 3],
  ]);
});

test('rankParticipants gives tied progress the same rank', () => {
  const ranked = rankParticipants([
    { userId: 'a', progress: 50 },
    { userId: 'b', progress: 50 },
    { userId: 'c', progress: 10 },
  ]);
  expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3]);
});

test('formatTarget renders by type', () => {
  expect(formatTarget('distance', 1609.344 * 100)).toBe('100 mi');
  expect(formatTarget('elevation', 3048)).toBe('10,000 ft');
  expect(formatTarget('rides', 12)).toBe('12 rides');
});
