import { weekStreak, formatDuration } from '@/lib/stats-core';

// Fixed "now": Wednesday 2026-06-24 (UTC).
const NOW = new Date('2026-06-24T12:00:00Z');

test('counts consecutive weeks ending in the current week', () => {
  const dates = ['2026-06-23T08:00:00Z', '2026-06-17T08:00:00Z', '2026-06-10T08:00:00Z'];
  expect(weekStreak(dates, NOW)).toBe(3);
});

test('still counts when only last week has a ride (grace for early in the week)', () => {
  const dates = ['2026-06-17T08:00:00Z', '2026-06-10T08:00:00Z'];
  expect(weekStreak(dates, NOW)).toBe(2);
});

test('breaks the streak on a skipped week', () => {
  const dates = ['2026-06-23T08:00:00Z', '2026-06-09T08:00:00Z']; // missed the week of the 16th
  expect(weekStreak(dates, NOW)).toBe(1);
});

test('zero when the most recent ride is older than last week', () => {
  expect(weekStreak(['2026-05-01T08:00:00Z'], NOW)).toBe(0);
  expect(weekStreak([], NOW)).toBe(0);
});

test('multiple rides in one week count as a single week', () => {
  const dates = ['2026-06-23T08:00:00Z', '2026-06-22T08:00:00Z', '2026-06-21T08:00:00Z'];
  expect(weekStreak(dates, NOW)).toBe(1);
});

test('formatDuration renders h/m', () => {
  expect(formatDuration(0)).toBe('0m');
  expect(formatDuration(90 * 60)).toBe('1h 30m');
  expect(formatDuration(45 * 60)).toBe('45m');
});

test('formatDuration never shows 60m at hour boundary', () => {
  expect(formatDuration(3599)).toBe('59m');
});
