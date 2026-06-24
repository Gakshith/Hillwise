import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import type { LngLat } from '@/lib/types';

export function useWatchLocation(): LngLat | null {
  const [pos, setPos] = useState<LngLat | null>(null);
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (loc) => setPos({ lng: loc.coords.longitude, lat: loc.coords.latitude }),
      );
    })();
    return () => { active = false; sub?.remove(); };
  }, []);
  return pos;
}
