jest.mock('@/lib/supabase', () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { ride_id: 'a1' }, error: null });
  const eq2 = jest.fn(() => ({ maybeSingle }));
  const eq1 = jest.fn(() => ({ eq: eq2 }));
  const select = jest.fn(() => ({ eq: eq1 }));
  const insert = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })) }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, insert, del } };
});

import { isActivityLiked, likeActivity, unlikeActivity } from '@/lib/activity-likes';

describe('activity-likes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('isActivityLiked true when a row exists', async () => {
    const { __mocks } = require('@/lib/supabase');
    const r = await isActivityLiked('u1', 'a1');
    expect(__mocks.from).toHaveBeenCalledWith('activity_likes');
    expect(r).toBe(true);
  });

  it('likeActivity inserts the pair', async () => {
    const { __mocks } = require('@/lib/supabase');
    await likeActivity('u1', 'a1');
    expect(__mocks.insert).toHaveBeenCalledWith({ user_id: 'u1', ride_id: 'a1' });
  });

  it('unlikeActivity deletes', async () => {
    const { __mocks } = require('@/lib/supabase');
    await unlikeActivity('u1', 'a1');
    expect(__mocks.del).toHaveBeenCalled();
  });
});
