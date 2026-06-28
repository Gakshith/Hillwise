jest.mock('@/lib/supabase', () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { route_id: 'rt1' }, error: null });
  const eq2 = jest.fn(() => ({ maybeSingle }));
  const eq1 = jest.fn(() => ({ eq: eq2, maybeSingle }));
  const select = jest.fn(() => ({ eq: eq1 }));
  const insert = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, select, insert, del } };
});

import { bookmarkRoute, isRouteBookmarked, unbookmarkRoute } from '@/lib/saved-route-bookmarks';

describe('saved-route-bookmarks', () => {
  beforeEach(() => jest.clearAllMocks());

  it('isRouteBookmarked returns true when a row exists', async () => {
    const { __mocks } = require('@/lib/supabase');
    const result = await isRouteBookmarked('u1', 'rt1');
    expect(__mocks.from).toHaveBeenCalledWith('saved_route_bookmarks');
    expect(result).toBe(true);
  });

  it('bookmarkRoute inserts the user/route pair', async () => {
    const { __mocks } = require('@/lib/supabase');
    await bookmarkRoute('u1', 'rt1');
    expect(__mocks.insert).toHaveBeenCalledWith({ user_id: 'u1', route_id: 'rt1' });
  });

  it('unbookmarkRoute deletes without throwing', async () => {
    const { __mocks } = require('@/lib/supabase');
    await expect(unbookmarkRoute('u1', 'rt1')).resolves.toBeUndefined();
    expect(__mocks.from).toHaveBeenCalledWith('saved_route_bookmarks');
    expect(__mocks.del).toHaveBeenCalled();
  });
});
