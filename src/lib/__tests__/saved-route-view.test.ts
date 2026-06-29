import { savedRouteSummary, type SavedRoute } from '@/lib/saved-route-view';

const row: SavedRoute = {
  id: 'r1',
  user_id: 'u1',
  origin_label: 'Mission District, San Francisco',
  origin_lng: -122.4194,
  origin_lat: 37.7599,
  dest_label: 'Twin Peaks, San Francisco',
  dest_lng: -122.4477,
  dest_lat: 37.7544,
  vehicle: 'bike',
  distance_m: 4506,
  ascent_m: 125,
  descent_m: 80,
  effort_score: 30,
  effort_bucket: 'Moderate',
  geometry: { coordinates: [], distanceM: 4506, durationS: 1000 },
  profile: null,
  is_public: false,
  completed_count: 0,
  rating: null,
  rating_count: 0,
  surface: null,
  created_at: '2026-06-23T00:00:00Z',
};

describe('savedRouteSummary', () => {
  it('formats a saved route row for display', () => {
    expect(savedRouteSummary(row)).toEqual({
      title: 'Mission District, San Francisco → Twin Peaks, San Francisco',
      stat: '2.8 mi · 410 ft climb',
      bucket: 'Moderate',
      score: 30,
    });
  });
});
