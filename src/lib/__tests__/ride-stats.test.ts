import { rideStats, type RecordedTrack } from '@/lib/ride-stats';

const track: RecordedTrack = {
  points: [
    { lng: 0, lat: 0, alt: 10, t: 0 },
    { lng: 0, lat: 0.001, alt: 15, t: 60_000 }, // ~111m N, +5m
    { lng: 0, lat: 0.002, alt: 12.5, t: 120_000 }, // ~111m N, -2.5m
  ],
};

describe('rideStats', () => {
  it('sums distance, duration, speed, ascent, descent', () => {
    const s = rideStats(track);
    expect(s.distanceM).toBeGreaterThan(200);
    expect(s.distanceM).toBeLessThan(240);
    expect(s.durationS).toBe(120);
    expect(s.avgSpeedMps).toBeCloseTo(s.distanceM / 120, 5);
    expect(s.ascentM).toBeCloseTo(5, 5);
    expect(s.descentM).toBeCloseTo(2.5, 5);
  });

  it('skips null altitudes and ignores sub-threshold noise', () => {
    const noisy: RecordedTrack = {
      points: [
        { lng: 0, lat: 0, alt: 10, t: 0 },
        { lng: 0, lat: 0.0001, alt: null, t: 10_000 }, // null alt: no ascent contribution
        { lng: 0, lat: 0.0002, alt: 10.4, t: 20_000 }, // +0.4m < 1m threshold: ignored
      ],
    };
    const s = rideStats(noisy);
    expect(s.ascentM).toBe(0);
    expect(s.descentM).toBe(0);
  });

  it('returns zeros for an empty/one-point track', () => {
    expect(rideStats({ points: [] })).toEqual({
      distanceM: 0, durationS: 0, avgSpeedMps: 0, ascentM: 0, descentM: 0,
    });
  });
});
