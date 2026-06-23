import { buildElevationPath } from '@/lib/elevation-graph';
import type { ElevationSample } from '@/lib/types';

describe('buildElevationPath', () => {
  const samples: ElevationSample[] = [
    { distanceM: 0, elevationM: 100 },
    { distanceM: 500, elevationM: 150 },
    { distanceM: 1000, elevationM: 80 },
  ];

  it('maps the first point to x=0 and the last point to x=width', () => {
    const width = 300;
    const height = 160;
    const { line } = buildElevationPath(samples, width, height);
    const points = line
      .replace('M ', '')
      .split(' L ')
      .map((pair) => pair.split(' ').map(Number));

    expect(points[0][0]).toBe(0);
    expect(points[points.length - 1][0]).toBe(width);
  });

  it('keeps all y values finite and within [0, height] for a flat route', () => {
    const height = 160;
    const flatSamples: ElevationSample[] = [
      { distanceM: 0, elevationM: 200 },
      { distanceM: 250, elevationM: 200 },
      { distanceM: 500, elevationM: 200 },
    ];
    const { line, minEl, maxEl } = buildElevationPath(flatSamples, 300, height);
    const points = line
      .replace('M ', '')
      .split(' L ')
      .map((pair) => pair.split(' ').map(Number));

    for (const [, y] of points) {
      expect(Number.isFinite(y)).toBe(true);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(height);
      expect(y).toBeCloseTo(height / 2, 1);
    }
    expect(minEl).toBe(200);
    expect(maxEl).toBe(200);
  });

  it('produces an area path closed down to the baseline', () => {
    const width = 300;
    const height = 160;
    const { line, area } = buildElevationPath(samples, width, height);
    expect(area).toBe(`${line} L ${width} ${height} L 0 ${height} Z`);
  });

  it('returns empty strings and zeroed elevations for empty samples', () => {
    const result = buildElevationPath([], 300, 160);
    expect(result).toEqual({ line: '', area: '', minEl: 0, maxEl: 0 });
  });
});
