jest.mock('@/lib/supabase', () => {
  const rpc = jest.fn().mockResolvedValue({
    data: [
      { user_id: 'u1', name: 'Ada', avatar_url: null, distance_m: 32186, ascent_m: 400, rides: 3 },
    ],
    error: null,
  });
  return { supabase: { rpc }, __mocks: { rpc } };
});

import { getFriendsLeaderboard } from '@/lib/leaderboard';

test('calls the RPC with a 7-day window and maps rows', async () => {
  const weekStart = new Date(2026, 5, 29); // Mon Jun 29 local
  const rows = await getFriendsLeaderboard(weekStart);
  const { __mocks } = require('@/lib/supabase');
  const args = __mocks.rpc.mock.calls[0];
  expect(args[0]).toBe('friends_leaderboard');
  expect(args[1].p_start).toBe(weekStart.toISOString());
  expect(args[1].p_end).toBe(new Date(2026, 6, 6).toISOString()); // +7 days
  expect(rows).toEqual([
    { userId: 'u1', name: 'Ada', avatarUrl: null, distanceM: 32186, ascentM: 400, rides: 3 },
  ]);
});
