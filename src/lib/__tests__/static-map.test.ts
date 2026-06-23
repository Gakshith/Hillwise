import { capCoordinates, staticMapUrl } from '@/lib/static-map';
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
