import { render } from '@testing-library/react-native';

import { RideCard } from '@/components/ride-card';
import type { Ride } from '@/lib/ride-types';

const ride: Ride = {
  id: 'r1', hostId: 'h', title: 'Saturday hills', description: null, vehicle: 'bike',
  startAt: '2999-01-03T08:00:00Z', endAt: null, meetLabel: 'Ferry Building', meetLat: 37.79, meetLng: -122.39,
  joinPolicy: 'open', visibility: 'public', capacity: 8, status: 'open', route: null,
  goingCount: 3, createdAt: '2026-06-01T00:00:00Z',
};

describe('RideCard', () => {
  it('shows the title, meeting point, and going/capacity', () => {
    const { getByText } = render(<RideCard ride={ride} onPress={() => {}} />);
    getByText('Saturday hills');
    getByText('Ferry Building');
    getByText('3/8 going');
  });
});
