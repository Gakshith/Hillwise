import { capCoordinates, staticMapUrl } from '@/lib/static-map';
import { GREEN, RED } from '@/lib/route-gradient';
import type { LngLat } from '@/lib/types';

const a: LngLat = { lng: -122.42, lat: 37.77 };
const b: LngLat = { lng: -122.41, lat: 37.78 };

describe('capCoordinates', () => {
  it('returns input unchanged when under the cap', () => {
    expect(capCoordinates([a, b], 100)).toEqual([a, b]);
  });

  it('downsamples but keeps first and last points', () => {
    const many: LngLat[] = Array.from({ length: 500 }, (_, i) => ({
      lng: -122 + i * 0.001,
      lat: 37 + i * 0.001,
    }));
    const capped = capCoordinates(many, 100);
    expect(capped.length).toBeLessThanOrEqual(101);
    expect(capped[0]).toEqual(many[0]);
    expect(capped[capped.length - 1]).toEqual(many[many.length - 1]);
  });
});

describe('staticMapUrl', () => {
  it('builds a Mapbox Static Images URL with a geojson route overlay', () => {
    const url = staticMapUrl([a, b], { token: 'tok123' });
    expect(url).toContain('https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/');
    expect(url).toContain('geojson(');
    expect(url).toContain('/auto/');
    expect(url).toContain('access_token=tok123');
  });

  it('returns empty string for no coordinates', () => {
    expect(staticMapUrl([], { token: 'tok' })).toBe('');
  });
});

describe('staticMapUrl with colored segments', () => {
  it('emits a FeatureCollection containing each segment stroke color', () => {
    const url = staticMapUrl(
      [{ lng: 0, lat: 0 }, { lng: 0, lat: 0.004 }],
      {
        token: 'tok',
        segments: [
          { coords: [{ lng: 0, lat: 0 }, { lng: 0, lat: 0.002 }], color: GREEN },
          { coords: [{ lng: 0, lat: 0.002 }, { lng: 0, lat: 0.004 }], color: RED },
        ],
      },
    );
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('FeatureCollection');
    expect(decoded).toContain(GREEN);
    expect(decoded).toContain(RED);
  });

  it('markers render as pin overlays before the geojson overlay', () => {
    const coords = [
      { lng: -122.4, lat: 37.7 },
      { lng: -122.41, lat: 37.71 },
    ];
    const url = staticMapUrl(coords, {
      token: 'tok',
      markers: [
        { lngLat: coords[0], color: '16A34A' },
        { lngLat: coords[1], color: 'DC2626' },
      ],
    });
    expect(url).toContain('pin-s+16A34A(-122.4,37.7)');
    expect(url).toContain('pin-s+DC2626(-122.41,37.71)');
    // pins come before the geojson overlay
    expect(url.indexOf('pin-s+16A34A')).toBeLessThan(url.indexOf('geojson('));
  });

  it('stays under the Mapbox URL length limit for a long, many-segment route', () => {
    // 80 alternating-color segments — mirrors a noisy real elevation profile that
    // flips grade bands frequently. capSegments must bring this under the limit.
    const segments = Array.from({ length: 80 }, (_, i) => {
      const lat0 = i * 0.002;
      const coords: LngLat[] = Array.from({ length: 8 }, (_, j) => ({
        lng: -122.4 + j * 0.0001,
        lat: lat0 + (0.002 * j) / 8,
      }));
      return { coords, color: i % 2 ? RED : GREEN };
    });
    const url = staticMapUrl(
      [{ lng: -122.4, lat: 0 }, { lng: -122.4, lat: 0.14 }],
      { token: 'tok', segments },
    );
    expect(url.length).toBeLessThan(8192);
  });
});
