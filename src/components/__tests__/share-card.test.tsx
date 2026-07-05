import { render, screen } from '@testing-library/react-native';

import { ShareCard } from '@/components/share-card';
import type { ShareCardModel } from '@/lib/share-card-core';

const model: ShareCardModel = {
  mapUrl: 'https://example.com/map.png',
  title: 'Sunset Headlands Loop',
  dateLine: 'Jul 1, 2026',
  riderName: 'Ada Lovelace',
  stats: [
    { label: 'Distance', value: '20.0 mi' },
    { label: 'Time', value: '1h 30m' },
    { label: 'Elev Gain', value: '2,001 ft' },
    { label: 'Avg Speed', value: '13.3 mph' },
  ],
};

describe('ShareCard', () => {
  it('renders title, rider · date, stats and brand', () => {
    render(<ShareCard model={model} />);
    expect(screen.getByText('Sunset Headlands Loop')).toBeOnTheScreen();
    expect(screen.getByText('Ada Lovelace · Jul 1, 2026')).toBeOnTheScreen();
    expect(screen.getByText('20.0 mi')).toBeOnTheScreen();
    expect(screen.getByText('13.3 mph')).toBeOnTheScreen();
    expect(screen.getByText('HILLWISE')).toBeOnTheScreen();
  });

  it('still renders the card (fallback block) when mapUrl is null', () => {
    render(<ShareCard model={{ ...model, mapUrl: null }} />);
    expect(screen.getByText('HILLWISE')).toBeOnTheScreen();
    expect(screen.getByText('Sunset Headlands Loop')).toBeOnTheScreen();
  });
});
