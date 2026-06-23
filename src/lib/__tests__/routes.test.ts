import { saveRoute } from '@/lib/routes';
import type { PlannedRoute } from '@/lib/types';

jest.mock('@/lib/supabase', () => {
  const insert = jest.fn().mockResolvedValue({ data: [{ id: 'r1' }], error: null });
  return { supabase: { from: jest.fn(() => ({ insert })), __insert: insert } };
});

const planned: PlannedRoute = {
  geometry: { distanceM: 800, durationS: 200, coordinates: [{ lng: 0, lat: 0 }] },
  profile: [{ distanceM: 0, elevationM: 0 }],
  effort: {
    score: 12,
    bucket: 'Easy',
    stats: { distanceM: 800, ascentM: 10, descentM: 5, maxGrade: 0.05, avgGrade: 0.03 },
  },
};

describe('saveRoute', () => {
  it('inserts a flattened row for the route', async () => {
    const { supabase } = require('@/lib/supabase');
    await saveRoute('user-1', {
      origin: { label: 'A', lng: 0, lat: 0 },
      dest: { label: 'B', lng: 1, lat: 1 },
      vehicle: 'bike',
      route: planned,
    });
    expect(supabase.from).toHaveBeenCalledWith('saved_routes');
    const row = supabase.__insert.mock.calls[0][0];
    expect(row).toMatchObject({
      user_id: 'user-1',
      vehicle: 'bike',
      effort_score: 12,
      effort_bucket: 'Easy',
      distance_m: 800,
    });
  });
});
