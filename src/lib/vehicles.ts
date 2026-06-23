import type { Vehicle } from '@/lib/types';

export type VehicleOption = { value: Vehicle; label: string; icon: string };

export const VEHICLE_OPTIONS: VehicleOption[] = [
  { value: 'bike', label: 'Bike', icon: 'bicycle' },
  { value: 'ebike', label: 'E-bike', icon: 'flash' },
  { value: 'scooter', label: 'Scooter', icon: 'speedometer' },
  { value: 'walk', label: 'Walk', icon: 'walk' },
];

export function vehicleLabel(v: Vehicle): string {
  return VEHICLE_OPTIONS.find((option) => option.value === v)!.label;
}
