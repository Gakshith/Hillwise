// Cross-platform current-location helper (web + native via expo-location).
// Returns null if permission is denied or location is unavailable — callers then
// simply fall back to unbiased search.

import * as Location from 'expo-location';

import type { LngLat } from '@/lib/types';

export async function getCurrentLocation(): Promise<LngLat | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return { lng: pos.coords.longitude, lat: pos.coords.latitude };
  } catch {
    return null;
  }
}
