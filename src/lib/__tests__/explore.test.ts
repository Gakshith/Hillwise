import { haversineMi, listPublicRoutes } from '@/lib/explore';

jest.mock('@/lib/supabase', () => {
  function mk(id: string, lat: number, lng: number, mi: number, ft: number, label: string) {
    return {
      id,
      origin_label: label,
      dest_label: 'X',
      vehicle: 'bike',
      origin_lng: lng,
      origin_lat: lat,
      dest_lng: lng,
      dest_lat: lat,
      distance_m: mi * 1609.34,
      ascent_m: ft * 0.3048,
      descent_m: 0,
      rating: 4.5,
      rating_count: 100,
      completed_count: 200,
      surface: 'paved',
      geometry: { coordinates: [[lng, lat]] },
    };
  }
  const rows = [
    mk('a', 37.77, -122.42, 3, 100, 'Easy-ish'), // ~0 mi from SF
    mk('b', 37.80, -122.27, 20, 100, 'far/long'), // ~9 mi away, long
    mk('c', 37.86, -122.48, 5, 1600, 'steep'), // Headlands, steep
  ];
  return {
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }),
        }),
      }),
    },
  };
});

const SF = { lng: -122.42, lat: 37.77 };

describe('haversineMi', () => {
  it('~0 for same point', () => {
    expect(haversineMi(SF, SF)).toBeLessThan(0.01);
  });
});

describe('listPublicRoutes', () => {
  it('sorts nearest-first and tags distance', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50 });
    expect(r.items[0].id).toBe('a');
    expect(r.items[0].distanceFromCenterMi).toBeLessThan(1);
    expect(r.total).toBe(3);
  });
  it('derives difficulty', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50 });
    const byId = Object.fromEntries(r.items.map((x) => [x.id, x.difficulty]));
    expect(byId.b).toBe('Hard'); // long
    expect(byId.c).toBe('Hard'); // steep
    expect(byId.a).toBe('Easy');
  });
  it('filters by difficulty', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 50, filters: { difficulty: ['Easy'] } });
    expect(r.items.map((x) => x.id)).toEqual(['a']);
  });
  it('excludes routes beyond radius', async () => {
    const r = await listPublicRoutes({ near: SF, radiusMi: 5 });
    expect(r.items.map((x) => x.id)).not.toContain('b');
  });
  it('paginates', async () => {
    const first = await listPublicRoutes({ near: SF, radiusMi: 50, page: 0, pageSize: 2 });
    expect(first.items).toHaveLength(2);
    const second = await listPublicRoutes({ near: SF, radiusMi: 50, page: 1, pageSize: 2 });
    expect(second.items).toHaveLength(1); // 3 routes, 2 per page → 1 left over
    expect(second.pageCount).toBe(2);
  });
});
