import {
  startOfWeek, addWeeks, weekLabel, rankRiders, gapToLeaderM,
  type LeaderRow,
} from '@/lib/leaderboard-core';

const row = (userId: string, name: string, distanceM: number): LeaderRow => ({
  userId, name, avatarUrl: null, distanceM, ascentM: 0, rides: 1,
});

test('startOfWeek returns Monday 00:00 local', () => {
  // 2026-07-04 is a Saturday; its week starts Mon 2026-06-29.
  const mon = startOfWeek(new Date(2026, 6, 4, 15, 30));
  expect(mon.getFullYear()).toBe(2026);
  expect(mon.getMonth()).toBe(5); // June
  expect(mon.getDate()).toBe(29);
  expect(mon.getHours()).toBe(0);
  expect(mon.getMinutes()).toBe(0);
});

test('startOfWeek treats Sunday as the end of the current week (prev Monday)', () => {
  // 2026-07-05 is a Sunday; week still starts Mon 2026-06-29.
  const mon = startOfWeek(new Date(2026, 6, 5, 10, 0));
  expect(mon.getDate()).toBe(29);
  expect(mon.getMonth()).toBe(5);
});

test('addWeeks shifts by 7-day multiples', () => {
  const base = new Date(2026, 5, 29);
  expect(addWeeks(base, -1).getDate()).toBe(22);
  expect(addWeeks(base, 1).getDate()).toBe(6); // July 6
});

test('weekLabel says "This week" for the week containing now', () => {
  const now = new Date(2026, 6, 1, 12, 0);
  expect(weekLabel(startOfWeek(now), now)).toBe('This week');
});

test('weekLabel gives a dated range for other weeks', () => {
  const now = new Date(2026, 6, 1, 12, 0);
  const prev = addWeeks(startOfWeek(now), -1);
  expect(weekLabel(prev, now)).toMatch(/Jun 22.*Jun 28/);
});

test('rankRiders sorts by distance desc with dense-rank ties by name', () => {
  const ranked = rankRiders([
    row('a', 'Ada', 1000),
    row('b', 'Bea', 3000),
    row('c', 'Cy', 3000),
    row('d', 'Dee', 500),
  ]);
  expect(ranked.map((r) => [r.name, r.rank])).toEqual([
    ['Bea', 1], ['Cy', 1], ['Ada', 2], ['Dee', 3],
  ]);
});

test('gapToLeaderM is 0 for the leader, positive behind, null if absent', () => {
  const ranked = rankRiders([row('a', 'Ada', 1000), row('b', 'Bea', 3000)]);
  expect(gapToLeaderM(ranked, 'b')).toBe(0);
  expect(gapToLeaderM(ranked, 'a')).toBe(2000);
  expect(gapToLeaderM(ranked, 'z')).toBeNull();
});
