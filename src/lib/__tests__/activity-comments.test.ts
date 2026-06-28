jest.mock('@/lib/supabase', () => {
  const order = jest.fn().mockResolvedValue({
    data: [{ id: 'c1', body: 'strong climb', created_at: 't0', user_id: 'u1' }],
    error: null,
  });
  const commentsEq = jest.fn(() => ({ order }));
  const inFn = jest.fn().mockResolvedValue({
    data: [{ id: 'u1', full_name: 'Ada', username: 'ada' }],
    error: null,
  });
  const insert = jest.fn().mockResolvedValue({ error: null });
  const delEq = jest.fn().mockResolvedValue({ error: null });
  const del = jest.fn(() => ({ eq: delEq }));
  const select = jest.fn((cols: string) => (cols.includes('body') ? { eq: commentsEq } : { in: inFn }));
  const from = jest.fn(() => ({ select, insert, delete: del }));
  return { supabase: { from }, __mocks: { from, insert, del, delEq } };
});

import { addActivityComment, deleteActivityComment, listActivityComments } from '@/lib/activity-comments';

describe('activity-comments', () => {
  beforeEach(() => jest.clearAllMocks());

  it('listActivityComments merges author names', async () => {
    const rows = await listActivityComments('a1');
    expect(rows).toEqual([
      { id: 'c1', body: 'strong climb', createdAt: 't0', userId: 'u1', authorName: 'Ada' },
    ]);
  });

  it('addActivityComment inserts ride/user/body', async () => {
    const { __mocks } = require('@/lib/supabase');
    await addActivityComment('a1', 'u1', 'nice');
    expect(__mocks.from).toHaveBeenCalledWith('activity_comments');
    expect(__mocks.insert).toHaveBeenCalledWith({ ride_id: 'a1', user_id: 'u1', body: 'nice' });
  });

  it('deleteActivityComment deletes by id', async () => {
    const { __mocks } = require('@/lib/supabase');
    await deleteActivityComment('c1');
    expect(__mocks.delEq).toHaveBeenCalledWith('id', 'c1');
  });
});
