import { render } from '@testing-library/react-native';

import { ExploreRouteCard } from '@/components/explore-route-card';
import type { ExploreRoute } from '@/lib/explore';

const route: ExploreRoute = {
  id: '1',
  name: 'Fern Creek and Hillside Loop',
  distanceM: 4926,
  ascentM: 30.5,
  descentM: 30.5,
  vehicle: 'bike',
  rating: 4.9,
  ratingCount: 200,
  completedCount: 485,
  surface: 'paved',
  difficulty: 'Easy',
  durationMin: 79,
  distanceMi: 3.06,
  geometry: { coordinates: [] },
  originLng: -122.4,
  originLat: 37.8,
  distanceFromCenterMi: 2,
};

it('shows name, rating, popularity, difficulty, stats', () => {
  const { getByText } = render(<ExploreRouteCard route={route} onPress={() => {}} />);
  getByText('Fern Creek and Hillside Loop');
  getByText('Easy');
  getByText('4.9');
  getByText('485');
  getByText(/3\.06 mi/);
});
