import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { useWatchLocation } from '@/hooks/use-watch-location';

jest.mock('expo-location');

describe('useWatchLocation', () => {
  it('returns the latest watched position', async () => {
    (Location as any).Accuracy = { High: 4 };
    let emit: (loc: any) => void = () => {};
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
    });
    (Location.watchPositionAsync as jest.Mock).mockImplementation(async (_opts, cb) => {
      emit = cb;
      return { remove: jest.fn() };
    });

    const { result } = renderHook(() => useWatchLocation());
    await waitFor(() => expect(Location.watchPositionAsync).toHaveBeenCalled());

    act(() => emit({ coords: { longitude: 1, latitude: 2 } }));
    await waitFor(() => expect(result.current).toEqual({ lng: 1, lat: 2 }));

    act(() => emit({ coords: { longitude: 3, latitude: 4 } }));
    await waitFor(() => expect(result.current).toEqual({ lng: 3, lat: 4 }));
  });
});
