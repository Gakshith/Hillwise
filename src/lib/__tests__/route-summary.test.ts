import { routeCardSummary, bucketColor } from '@/lib/route-summary';
import type { PlannedRoute } from '@/lib/types';

const route: PlannedRoute = {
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

describe('routeCardSummary', () => {
  it('derives the card summary from a planned route', () => {
    expect(routeCardSummary(route)).toEqual({
      stat: '2.8 mi · 410 ft climb',
      bucket: 'Easy',
      score: 12,
    });
  });
});

describe('bucketColor', () => {
  it('maps Easy to green', () => {
    expect(bucketColor('Easy')).toBe('#34C759');
  });

  it('maps Moderate to orange', () => {
    expect(bucketColor('Moderate')).toBe('#FF9F0A');
  });

  it('maps Hard to red', () => {
    expect(bucketColor('Hard')).toBe('#FF3B30');
  });
});
