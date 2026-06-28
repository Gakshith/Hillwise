import { render, screen } from '@testing-library/react-native';

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ accent: '#0a0', textSecondary: '#888', border: '#ccc' }) }));
jest.mock('@/lib/saved-route-bookmarks', () => ({
  isRouteBookmarked: jest.fn().mockResolvedValue(false),
  bookmarkRoute: jest.fn(),
  unbookmarkRoute: jest.fn(),
}));
jest.mock('@/lib/routes', () => ({ setRouteShared: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-linking', () => ({ createURL: jest.fn((p: string) => `hillwise:/${p}`) }));

const mockAuth = { session: { user: { id: 'owner-1' } } };
jest.mock('@/lib/auth', () => ({ useAuth: () => mockAuth }));

import { RouteActions } from '@/components/route-actions';

const renderWithClient = (ui: React.ReactElement) => {
  const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

describe('<RouteActions />', () => {
  it('owner sees Comment + Share, no Save', () => {
    mockAuth.session.user.id = 'owner-1';
    renderWithClient(<RouteActions routeId="rt1" title="A → B" ownerId="owner-1" />);
    expect(screen.getByLabelText('Comment')).toBeTruthy();
    expect(screen.getByLabelText('Share')).toBeTruthy();
    expect(screen.queryByLabelText('Save')).toBeNull();
  });

  it('visitor sees Comment + Save + Share', () => {
    mockAuth.session.user.id = 'visitor-9';
    renderWithClient(<RouteActions routeId="rt1" title="A → B" ownerId="owner-1" />);
    expect(screen.getByLabelText('Comment')).toBeTruthy();
    expect(screen.getByLabelText('Save')).toBeTruthy();
    expect(screen.getByLabelText('Share')).toBeTruthy();
  });
});
