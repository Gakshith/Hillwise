import { metersToFeet, metersToMiles, formatStat } from '@/lib/units';

describe('units', () => {
  it('converts meters to feet', () => {
    expect(metersToFeet(100)).toBeCloseTo(328.084, 2);
  });

  it('converts meters to miles', () => {
    expect(metersToMiles(1609.344)).toBeCloseTo(1, 5);
  });

  it('formats a headline stat string in imperial', () => {
    expect(formatStat(4506, 125)).toBe('2.8 mi · 410 ft climb');
  });
});
