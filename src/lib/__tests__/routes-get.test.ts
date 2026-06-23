import { getSavedRoute } from '@/lib/routes';

jest.mock('@/lib/supabase', () => {
  const maybeSingle = jest
    .fn()
    .mockResolvedValue({ data: { id: 'r1', origin_label: 'A', dest_label: 'B' }, error: null });
  const eq = jest.fn(() => ({ maybeSingle }));
  const select = jest.fn(() => ({ eq }));
  return { supabase: { from: jest.fn(() => ({ select })) } };
});

describe('getSavedRoute', () => {
  it('fetches a single saved route by id', async () => {
    const route = await getSavedRoute('r1');
    expect(route?.id).toBe('r1');
    const { supabase } = require('@/lib/supabase');
    expect(supabase.from).toHaveBeenCalledWith('saved_routes');
  });
});
