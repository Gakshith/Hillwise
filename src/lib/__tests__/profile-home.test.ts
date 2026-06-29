import { updateProfile } from '@/lib/profile';

const captured: any = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (row: any) => {
        Object.assign(captured, row);
        return { eq: async () => ({ error: null }) };
      },
    }),
  },
}));

it('updateProfile writes home fields', async () => {
  await updateProfile('u1', { homeLabel: 'Home', homeLng: -122.4, homeLat: 37.7 });
  expect(captured.home_label).toBe('Home');
  expect(captured.home_lng).toBe(-122.4);
  expect(captured.home_lat).toBe(37.7);
});
