jest.mock('@/lib/supabase', () => {
  const updEq = jest.fn().mockResolvedValue({ error: null });
  const update = jest.fn(() => ({ eq: updEq }));
  const order = jest.fn().mockResolvedValue({
    data: [{ saved_routes: { id: 'rt1', origin_label: 'A', dest_label: 'B' } }],
    error: null,
  });
  const selEq = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ eq: selEq }));
  const from = jest.fn(() => ({ update, select }));
  return { supabase: { from }, __mocks: { from, update, updEq, select } };
});

import { listBookmarkedRoutes, setRouteShared } from '@/lib/routes';

describe('routes social', () => {
  it('setRouteShared flips is_public on the route', async () => {
    const { __mocks } = require('@/lib/supabase');
    await setRouteShared('rt1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_routes');
    expect(__mocks.update).toHaveBeenCalledWith({ is_public: true });
    expect(__mocks.updEq).toHaveBeenCalledWith('id', 'rt1');
  });

  it('listBookmarkedRoutes unwraps the joined saved_routes rows', async () => {
    const { __mocks } = require('@/lib/supabase');
    const rows = await listBookmarkedRoutes('u1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_route_bookmarks');
    expect(rows).toEqual([{ id: 'rt1', origin_label: 'A', dest_label: 'B' }]);
  });
});
