import { render, screen } from '@testing-library/react-native';

import { ElevationGraph } from '@/components/elevation-graph';
import type { ElevationSample } from '@/lib/types';

describe('ElevationGraph', () => {
  it('renders a placeholder when samples is empty', () => {
    render(<ElevationGraph samples={[]} />);

    expect(screen.getByText('No elevation data')).toBeOnTheScreen();
  });

  it('does not render the placeholder when samples are provided', () => {
    const samples: ElevationSample[] = [
      { distanceM: 0, elevationM: 0 },
      { distanceM: 100, elevationM: 20 },
      { distanceM: 200, elevationM: 10 },
    ];

    render(<ElevationGraph samples={samples} />);

    expect(screen.queryByText('No elevation data')).toBeNull();
  });
});
