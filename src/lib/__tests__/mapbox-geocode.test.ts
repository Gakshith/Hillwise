import { geocode } from '@/lib/mapbox';

describe('geocode', () => {
  it('maps a Mapbox geocoding response to {label,lng,lat}', async () => {
    const fakeFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          { place_name: 'Twin Peaks, SF', center: [-122.4477, 37.7544] },
        ],
      }),
    });
    const results = await geocode('twin peaks', { fetchFn: fakeFetch as any });
    expect(results[0]).toEqual({
      label: 'Twin Peaks, SF',
      lng: -122.4477,
      lat: 37.7544,
    });
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it('returns [] for an empty query without calling the network', async () => {
    const fakeFetch = jest.fn();
    expect(await geocode('  ', { fetchFn: fakeFetch as any })).toEqual([]);
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it('biases results to a proximity point when provided', async () => {
    const fakeFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [] }) });
    await geocode('twin', {
      fetchFn: fakeFetch as any,
      proximity: { lng: -122.42, lat: 37.77 },
    });
    const url = (fakeFetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('proximity=-122.42,37.77');
  });
});
