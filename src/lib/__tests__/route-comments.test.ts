jest.mock('@/lib/supabase', () => {
  // comments query: from('route_comments').select(...).eq(...).order(...)
  const order = jest.fn().mockResolvedValue({
    data: [{ id: 'c1', body: 'nice climb', created_at: 't0', user_id: 'u1' }],
    error: null,
  });
  const commentsEq = jest.fn(() => ({ order }));
  // profiles query: from('profiles').select(...).in(...)
  const inFn = jest.fn().mockResolvedValue({
    data: [{ id: 'u1', full_name: 'Ada', username: 'ada', avatar_url: null }],
    error: null,
  });
  const insert = jest.fn().mockResolvedValue({ error: null });
  const delEq = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: delEq }));
  const select = jest.fn((cols: string) =>
    cols.includes('body') ? { eq: commentsEq } : { in: inFn },
  );
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, insert, inFn, del, delEq } };
});

import { addRouteComment, deleteRouteComment, listRouteComments } from '@/lib/route-comments';

describe('route-comments', () => {
  it('listRouteComments merges author name from profiles', async () => {
    const rows = await listRouteComments('rt1');
    expect(rows).toEqual([
      { id: 'c1', body: 'nice climb', createdAt: 't0', userId: 'u1', authorName: 'Ada', avatarUrl: null },
    ]);
  });

  it('addRouteComment inserts route/user/body', async () => {
    const { __mocks } = require('@/lib/supabase');
    await addRouteComment('rt1', 'u1', 'hello');
    expect(__mocks.from).toHaveBeenCalledWith('route_comments');
    expect(__mocks.insert).toHaveBeenCalledWith({ route_id: 'rt1', user_id: 'u1', body: 'hello' });
  });

  it('deleteRouteComment deletes by id', async () => {
    const { __mocks } = require('@/lib/supabase');
    await deleteRouteComment('c1');
    expect(__mocks.from).toHaveBeenCalledWith('route_comments');
    expect(__mocks.del).toHaveBeenCalled();
    expect(__mocks.delEq).toHaveBeenCalledWith('id', 'c1');
  });
});
