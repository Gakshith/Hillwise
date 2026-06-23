import { fireEvent, render, screen } from '@testing-library/react-native';

import { RouteCard } from '@/components/route-card';
import type { PlannedRoute } from '@/lib/types';

const fixture: PlannedRoute = {
  geometry: { coordinates: [], distanceM: 4506, durationS: 0 },
  profile: [],
  effort: {
    score: 12,
    bucket: 'Easy',
    stats: {
      distanceM: 4506,
      ascentM: 125,
      descentM: 0,
      maxGrade: 0.1,
      avgGrade: 0.05,
    },
  },
};

describe('<RouteCard />', () => {
  it('renders rank, stat, bucket, and effort score', () => {
    render(<RouteCard route={fixture} rank={1} onPress={() => {}} />);
    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('2.8 mi · 410 ft climb')).toBeTruthy();
    expect(screen.getByText('Easy')).toBeTruthy();
    expect(screen.getByText('Effort 12/100')).toBeTruthy();
  });

  it('calls onPress when tapped', () => {
    const onPress = jest.fn();
    render(<RouteCard route={fixture} rank={1} onPress={onPress} />);
    fireEvent.press(screen.getByText('2.8 mi · 410 ft climb'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
