import { act, renderHook } from '@testing-library/react-native';

let emit: ((loc: { coords: { longitude: number; latitude: number; altitude: number | null } }) => void) | undefined;
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  watchPositionAsync: jest.fn(async (_opts, cb) => {
    emit = cb;
    return { remove: jest.fn() };
  }),
}));

import { useRideRecorder } from '@/hooks/use-ride-recorder';

describe('useRideRecorder', () => {
  it('accumulates fixes into track points and stop() returns them', async () => {
    const { result } = renderHook(() => useRideRecorder());
    await act(async () => {});
    await act(async () => {
      emit?.({ coords: { longitude: 1, latitude: 2, altitude: 10 } });
      emit?.({ coords: { longitude: 1.001, latitude: 2.001, altitude: 12 } });
    });
    expect(result.current.position).toEqual({ lng: 1.001, lat: 2.001 });
    const track = result.current.stop();
    expect(track.points).toHaveLength(2);
    expect(track.points[0]).toMatchObject({ lng: 1, lat: 2, alt: 10 });
    expect(typeof track.points[0].t).toBe('number');
  });
});
