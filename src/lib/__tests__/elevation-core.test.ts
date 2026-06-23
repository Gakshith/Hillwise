import { decodeTerrainRgb, sampleCoordinates } from '@/lib/elevation';
import type { LngLat } from '@/lib/types';

describe('decodeTerrainRgb', () => {
  // Mapbox Terrain-RGB: height = -10000 + ((R*65536 + G*256 + B) * 0.1)
  it('decodes sea level (0 m)', () => {
    // encoded value 100000 → 0 m
    expect(decodeTerrainRgb(1, 134, 160)).toBeCloseTo(0, 1);
  });
  it('decodes a positive elevation', () => {
    // encoded value 100500 → 50 m
    expect(decodeTerrainRgb(1, 136, 148)).toBeCloseTo(50, 1);
  });
});

describe('sampleCoordinates', () => {
  const line: LngLat[] = [
    { lng: 0, lat: 0 },
    { lng: 0, lat: 0.01 }, // ~1.11 km north
  ];
  it('resamples a polyline to roughly even spacing', () => {
    const pts = sampleCoordinates(line, 300); // ~300 m spacing
    expect(pts.length).toBeGreaterThanOrEqual(4);
    expect(pts[0]).toEqual(line[0]);
    expect(pts[pts.length - 1].lat).toBeCloseTo(0.01, 4);
  });
});
