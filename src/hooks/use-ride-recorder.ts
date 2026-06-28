import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import type { RecordedTrack, TrackPoint } from '@/lib/ride-stats';
import type { LngLat } from '@/lib/types';

export function useRideRecorder(): {
  points: TrackPoint[];
  position: LngLat | null;
  stop: () => RecordedTrack;
} {
  const pointsRef = useRef<TrackPoint[]>([]);
  const [position, setPosition] = useState<LngLat | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (loc) => {
          const p: TrackPoint = {
            lng: loc.coords.longitude,
            lat: loc.coords.latitude,
            alt: loc.coords.altitude ?? null,
            t: Date.now(),
          };
          pointsRef.current = [...pointsRef.current, p];
          setPosition({ lng: p.lng, lat: p.lat });
        },
      );
    })();
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  return {
    points: pointsRef.current,
    position,
    stop: () => ({ points: pointsRef.current }),
  };
}
