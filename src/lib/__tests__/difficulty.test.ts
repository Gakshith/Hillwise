import { difficultyFromMetrics } from '@/lib/difficulty';

const MI = 1609.34;
const FT = 0.3048;

describe('difficultyFromMetrics', () => {
  it('Easy when short and low ascent', () => {
    expect(difficultyFromMetrics(3 * MI, 100 * FT)).toBe('Easy');
  });
  it('Hard when long', () => {
    expect(difficultyFromMetrics(13 * MI, 100 * FT)).toBe('Hard');
  });
  it('Hard when steep', () => {
    expect(difficultyFromMetrics(3 * MI, 1600 * FT)).toBe('Hard');
  });
  it('Moderate in between', () => {
    expect(difficultyFromMetrics(7 * MI, 600 * FT)).toBe('Moderate');
  });
  it('boundary: exactly Easy ceiling stays Easy', () => {
    expect(difficultyFromMetrics(4.99 * MI, 249 * FT)).toBe('Easy');
  });
});
