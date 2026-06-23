import { getRouteAlternatives } from '@/lib/mapbox';

describe('getRouteAlternatives', () => {
  it('parses Mapbox directions routes into RouteGeometry[]', async () => {
    const fakeFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [
          {
            distance: 4506.2,
            duration: 1200.5,
            geometry: {
              coordinates: [
                [-122.42, 37.77],
                [-122.41, 37.78],
              ],
            },
          },
        ],
      }),
    });
    const routes = await getRouteAlternatives(
      { lng: -122.42, lat: 37.77 },
      { lng: -122.41, lat: 37.78 },
      { fetchFn: fakeFetch as any },
    );
    expect(routes).toHaveLength(1);
    expect(routes[0].distanceM).toBeCloseTo(4506.2, 1);
    expect(routes[0].coordinates[0]).toEqual({ lng: -122.42, lat: 37.77 });
    const calledUrl = (fakeFetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('/directions/v5/mapbox/cycling/');
    expect(calledUrl).toContain('alternatives=true');
  });
});
