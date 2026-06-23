import { VEHICLE_OPTIONS, vehicleLabel } from '@/lib/vehicles';

describe('VEHICLE_OPTIONS', () => {
  it('maps to all four vehicles in order', () => {
    expect(VEHICLE_OPTIONS.map((option) => option.value)).toEqual([
      'bike',
      'ebike',
      'scooter',
      'walk',
    ]);
  });

  it('gives every option a non-empty label and icon', () => {
    for (const option of VEHICLE_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(option.icon.length).toBeGreaterThan(0);
    }
  });
});

describe('vehicleLabel', () => {
  it('returns the matching label', () => {
    expect(vehicleLabel('ebike')).toBe('E-bike');
    expect(vehicleLabel('walk')).toBe('Walk');
  });
});
