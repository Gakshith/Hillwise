jest.mock('@/lib/supabase', () => {
  const rpc = jest.fn().mockResolvedValue({
    data: [{
      title: 'Sat Coffee Loop', start_at: '2026-07-11T15:00:00Z', end_at: null,
      meet_label: 'Ferry Building', vehicle: 'bike', status: 'open',
      going_count: 4, capacity: 8, host_name: 'Ada', host_avatar: null,
      distance_m: 32186, ascent_m: 400,
    }],
    error: null,
  });
  return { supabase: { rpc }, __mocks: { rpc } };
});

import { getInviteRide } from '@/lib/invites';

test('maps the RPC row to InviteRide', async () => {
  const r = await getInviteRide('ride-1');
  const { __mocks } = require('@/lib/supabase');
  expect(__mocks.rpc).toHaveBeenCalledWith('ride_invite_view', { p_ride: 'ride-1' });
  expect(r).toEqual({
    title: 'Sat Coffee Loop', startAt: '2026-07-11T15:00:00Z', endAt: null,
    meetLabel: 'Ferry Building', vehicle: 'bike', status: 'open',
    goingCount: 4, capacity: 8, hostName: 'Ada', hostAvatar: null,
    distanceM: 32186, ascentM: 400,
  });
});

test('returns null when the ride does not exist', async () => {
  const { __mocks } = require('@/lib/supabase');
  __mocks.rpc.mockResolvedValueOnce({ data: [], error: null });
  expect(await getInviteRide('nope')).toBeNull();
});
