jest.mock('@/lib/activity-photos', () => ({
  uploadActivityPhotos: jest.fn().mockResolvedValue(['https://cdn/p0.jpg']),
}));

jest.mock('@/lib/supabase', () => {
  const single = jest.fn().mockResolvedValue({ data: { id: 'act1' }, error: null });
  const insertSelect = jest.fn(() => ({ single }));
  const insert = jest.fn(() => ({ select: insertSelect }));
  // from-level select (used by recordSegmentEfforts): resolve to no segments.
  const select = jest.fn().mockResolvedValue({ data: [], error: null });
  const from = jest.fn(() => ({ insert, select }));
  const rpc = jest.fn().mockResolvedValue({ data: null, error: null });
  return { supabase: { from, rpc }, __mocks: { from, insert, rpc } };
});

import { createCompletedRide } from '@/lib/activities';

const baseInput = {
  userId: 'u1', title: 'Morning ride', vehicle: 'bike' as const,
  startedAt: '2026-06-28T08:00:00Z', endedAt: '2026-06-28T09:00:00Z',
  track: { points: [{ lng: 0, lat: 0, alt: 1, t: 0 }] },
  stats: { distanceM: 1000, durationS: 3600, avgSpeedMps: 0.28, ascentM: 50, descentM: 40 },
  photoUris: ['file://a.jpg'], isPublic: true,
};

describe('createCompletedRide', () => {
  it('uploads photos then inserts a flattened row and returns the id', async () => {
    const { uploadActivityPhotos } = require('@/lib/activity-photos');
    const { __mocks } = require('@/lib/supabase');
    const id = await createCompletedRide(baseInput);
    expect(uploadActivityPhotos).toHaveBeenCalledWith('u1', ['file://a.jpg']);
    expect(__mocks.from).toHaveBeenCalledWith('completed_rides');
    const row = __mocks.insert.mock.calls[0][0];
    expect(row).toMatchObject({
      user_id: 'u1', title: 'Morning ride', vehicle: 'bike',
      distance_m: 1000, duration_s: 3600, ascent_m: 50, descent_m: 40,
      avg_speed_mps: 0.28, is_public: true, photos: ['https://cdn/p0.jpg'],
    });
    expect(row.geometry).toEqual({ coordinates: [{ lng: 0, lat: 0 }] });
    expect(id).toBe('act1');
  });
});
