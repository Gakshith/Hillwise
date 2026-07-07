// src/constants/__tests__/theme.test.ts
import { Radii, Typography, StateOpacity, Elevation } from '@/constants/theme';

describe('design tokens', () => {
  it('exposes a radii scale with a pill value', () => {
    expect(Radii.sm).toBe(8);
    expect(Radii.pill).toBe(999);
  });
  it('typography entries carry size, lineHeight and weight', () => {
    expect(Typography.title.fontSize).toBeGreaterThan(Typography.body.fontSize);
    expect(Typography.body.lineHeight).toBeGreaterThan(Typography.body.fontSize);
    expect(Typography.h1.fontWeight).toBe('800');
  });
  it('state opacities descend hover > pressed > disabled', () => {
    expect(StateOpacity.hover).toBeGreaterThan(StateOpacity.pressed);
    expect(StateOpacity.pressed).toBeGreaterThan(StateOpacity.disabled);
  });
  it('elevation presets are objects', () => {
    expect(typeof Elevation.md).toBe('object');
  });
});
