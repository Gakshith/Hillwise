jest.mock('@/lib/supabase', () => {
  const upsert = jest.fn().mockResolvedValue({ error: null });
  const order = jest.fn().mockResolvedValue({
    data: [
      { user_id: 'u1', lng: 1, lat: 2, updated_at: '2026-06-29T00:00:00Z' },
    ],
    error: null,
  });
  const eq = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ eq }));
  const update = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ upsert, select, update }));
  const rpc = jest.fn().mockResolvedValue({
    data: [{ ride_id: 'ride1', user_id: 's1', lng: 3, lat: 4, updated_at: '2026-06-29T00:00:00Z' }],
    error: null,
  });
  return { supabase: { from, rpc }, __mocks: { upsert, from, rpc } };
});

import { upsertSnapshot, readSnapshot, readSpectatorSnapshot } from '@/lib/peloton-channel';

describe('peloton-channel', () => {
  it('upsertSnapshot writes the rider row to live_ride_members', async () => {
    await upsertSnapshot('ride1', 'u1', { lng: 1, lat: 2, speedMps: 5 });
    const { __mocks } = require('@/lib/supabase');
    expect(__mocks.from).toHaveBeenCalledWith('live_ride_members');
    expect(__mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ ride_id: 'ride1', user_id: 'u1', lng: 1, lat: 2, speed_mps: 5, is_live: true }),
      { onConflict: 'ride_id,user_id' },
    );
  });

  it('readSnapshot maps rows to LivePos with epoch updatedAt', async () => {
    const rows = await readSnapshot('ride1');
    expect(rows[0]).toEqual({ userId: 'u1', lng: 1, lat: 2, updatedAt: Date.parse('2026-06-29T00:00:00Z') });
  });

  it('readSpectatorSnapshot calls the token RPC and surfaces the ride id', async () => {
    const { rideId, riders } = await readSpectatorSnapshot('tok');
    const { __mocks } = require('@/lib/supabase');
    expect(__mocks.rpc).toHaveBeenCalledWith('peloton_spectator_view', { p_token: 'tok' });
    expect(rideId).toBe('ride1');
    expect(riders[0].userId).toBe('s1');
  });
});
