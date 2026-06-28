import { render, screen } from '@testing-library/react-native';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ text: '#fff', textSecondary: '#888', border: '#333', accent: '#e8772e', background: '#111', backgroundElement: '#222' }),
}));
jest.mock('@/components/route-map', () => ({ RouteMap: () => null }));

import { ActivityCard } from '@/components/activity-card';

const ride = {
  id: 'act1', user_id: 'u1', title: 'Pig Farm challenge', vehicle: 'bike',
  duration_s: 17760, distance_m: 71_450, ascent_m: 845, descent_m: 845, avg_speed_mps: 5.4,
  geometry: { coordinates: [{ lng: 0, lat: 0 }, { lng: 0.1, lat: 0.1 }] }, photos: [],
  is_public: true, started_at: '', ended_at: '', created_at: '2026-06-21T12:00:00Z',
} as never;

const meta = {
  authorName: 'Jay Sul', avatarUrl: null, locationLabel: 'California, United States',
  likeCount: 1, commentCount: 0, isOwn: false, liked: false, following: false,
};

describe('<ActivityCard />', () => {
  it('renders author, title, location, and like/comment counts', () => {
    render(<ActivityCard ride={ride} meta={meta} />);
    expect(screen.getByText(/Jay Sul/)).toBeTruthy();
    expect(screen.getByText('Pig Farm challenge')).toBeTruthy();
    expect(screen.getByText(/California, United States/)).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy(); // like count
  });

  it('shows Follow only when showFollow is set', () => {
    const { rerender } = render(<ActivityCard ride={ride} meta={meta} />);
    expect(screen.queryByLabelText('Follow')).toBeNull();
    rerender(<ActivityCard ride={ride} meta={meta} showFollow onFollow={() => {}} />);
    expect(screen.getByLabelText('Follow')).toBeTruthy();
  });
});
