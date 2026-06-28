import { clearRecordedRide, getRecordedRide, setRecordedRide } from '@/lib/recorded-ride';

describe('recorded-ride stash', () => {
  it('stores and returns the recorded track + vehicle', () => {
    setRecordedRide({ points: [{ lng: 1, lat: 2, alt: 3, t: 0 }] }, 'bike');
    expect(getRecordedRide()).toEqual({
      track: { points: [{ lng: 1, lat: 2, alt: 3, t: 0 }] },
      vehicle: 'bike',
    });
  });

  it('clears to null', () => {
    setRecordedRide({ points: [] }, 'bike');
    clearRecordedRide();
    expect(getRecordedRide()).toBeNull();
  });
});
