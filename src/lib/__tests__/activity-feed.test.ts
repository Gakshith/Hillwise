jest.mock('@/lib/supabase', () => {
  const limit = jest.fn().mockResolvedValue({
    data: [
      { id: 'far', user_id: 'other', is_public: true, geometry: { coordinates: [{ lng: 10, lat: 10 }] } },
      { id: 'near', user_id: 'other', is_public: true, geometry: { coordinates: [{ lng: 0.1, lat: 0.1 }] } },
    ],
    error: null,
  });
  const order = jest.fn(() => ({ limit }));
  const neq = jest.fn(() => ({ order }));
  const eq = jest.fn(() => ({ neq }));
  const select = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ select }));
  return { supabase: { from }, __mocks: { from, eq, neq } };
});

import { listRegionActivities } from '@/lib/activity-feed';

describe('listRegionActivities', () => {
  it('excludes the viewer and orders nearest-start-first when origin is given', async () => {
    const { __mocks } = require('@/lib/supabase');
    const rows = await listRegionActivities('me', { lng: 0, lat: 0 });
    expect(__mocks.from).toHaveBeenCalledWith('completed_rides');
    expect(__mocks.eq).toHaveBeenCalledWith('is_public', true);
    expect(__mocks.neq).toHaveBeenCalledWith('user_id', 'me');
    expect(rows.map((r) => r.id)).toEqual(['near', 'far']);
  });

  it('keeps query order when origin is null', async () => {
    const rows = await listRegionActivities('me', null);
    expect(rows.map((r) => r.id)).toEqual(['far', 'near']);
  });
});
