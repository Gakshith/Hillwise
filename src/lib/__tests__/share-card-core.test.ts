import { buildCardModel } from '@/lib/share-card-core';

const base = {
  title: 'Sunset Headlands Loop',
  startedAt: '2026-07-01T18:05:00Z',
  distanceM: 32186, // 20.0 mi
  durationS: 5400, // 1h 30m
  ascentM: 610, // ~2001 ft
  avgSpeedMps: 5.96, // ~13.3 mph
  coords: [
    { lng: -122.5, lat: 37.83 },
    { lng: -122.49, lat: 37.84 },
  ],
  riderName: 'Ada Lovelace',
  riderUsername: 'ada',
};
const mapUrlFor = (coords: { lng: number; lat: number }[]) => `map://${coords.length}`;

test('builds stats, title, rider and map url', () => {
  const m = buildCardModel(base, mapUrlFor);
  expect(m.title).toBe('Sunset Headlands Loop');
  expect(m.riderName).toBe('Ada Lovelace');
  expect(m.mapUrl).toBe('map://2');
  expect(m.stats).toEqual([
    { label: 'Distance', value: '20.0 mi' },
    { label: 'Time', value: '1h 30m' },
    { label: 'Elev Gain', value: '2,001 ft' },
    { label: 'Avg Speed', value: '13.3 mph' },
  ]);
});

test('dateLine formats the start date', () => {
  const m = buildCardModel(base, mapUrlFor);
  // Local-date formatted like "Jul 1, 2026" (locale default; assert month+year present)
  expect(m.dateLine).toContain('2026');
  expect(m.dateLine.length).toBeGreaterThan(5);
});

test('mapUrl is null when geometry has fewer than 2 coords', () => {
  const m = buildCardModel({ ...base, coords: [] }, mapUrlFor);
  expect(m.mapUrl).toBeNull();
  const one = buildCardModel({ ...base, coords: [base.coords[0]] }, mapUrlFor);
  expect(one.mapUrl).toBeNull();
});

test('rider name falls back name → username → "A rider"', () => {
  expect(buildCardModel({ ...base, riderName: null }, mapUrlFor).riderName).toBe('ada');
  expect(
    buildCardModel({ ...base, riderName: null, riderUsername: null }, mapUrlFor).riderName,
  ).toBe('A rider');
});

test('sub-hour duration renders minutes only', () => {
  const m = buildCardModel({ ...base, durationS: 2460 }, mapUrlFor); // 41m
  expect(m.stats.find((s) => s.label === 'Time')!.value).toBe('41m');
});

test('duration never renders 60m at the hour boundary', () => {
  const m = buildCardModel({ ...base, durationS: 3599 }, mapUrlFor); // 59m 59s
  expect(m.stats.find((s) => s.label === 'Time')!.value).toBe('59m');
});
