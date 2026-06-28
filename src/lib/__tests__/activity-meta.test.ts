jest.mock('@/lib/profile', () => ({
  getMyProfile: jest.fn().mockResolvedValue({ fullName: 'Jay Sul', username: 'jay', avatarUrl: 'a.jpg' }),
}));
jest.mock('@/lib/mapbox', () => ({
  reverseGeocode: jest.fn().mockResolvedValue({ label: 'California, United States', lng: 0, lat: 0 }),
}));
jest.mock('@/lib/activity-likes', () => ({ isActivityLiked: jest.fn().mockResolvedValue(true) }));
jest.mock('@/lib/follows', () => ({ getFollowStats: jest.fn().mockResolvedValue({ followers: 2, following: 1, isFollowing: true }) }));
jest.mock('@/lib/supabase', () => {
  const eq = jest.fn().mockResolvedValue({ count: 3, error: null });
  const select = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ select }));
  return { supabase: { from } };
});

import { loadActivityMeta } from '@/lib/activity-meta';

const ride = {
  id: 'act1', user_id: 'u1',
  geometry: { coordinates: [{ lng: -122.4, lat: 37.7 }, { lng: -122.5, lat: 37.8 }] },
} as never;

describe('loadActivityMeta', () => {
  it('resolves author name, location label, counts, and ownership', async () => {
    const meta = await loadActivityMeta(ride, 'u1');
    expect(meta.authorName).toBe('Jay Sul');
    expect(meta.avatarUrl).toBe('a.jpg');
    expect(meta.locationLabel).toBe('California, United States');
    expect(meta.likeCount).toBe(3);
    expect(meta.commentCount).toBe(3);
    expect(meta.isOwn).toBe(true);
    expect(meta.liked).toBe(true);
    expect(meta.following).toBe(false); // own activity → following is false
  });
});
