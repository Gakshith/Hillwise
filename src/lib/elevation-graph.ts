import type { ElevationSample } from '@/lib/types';

type ElevationPath = {
  line: string;
  area: string;
  minEl: number;
  maxEl: number;
};

/** Builds SVG path strings for an elevation profile from distance/elevation samples. */
export function buildElevationPath(
  samples: ElevationSample[],
  width: number,
  height: number
): ElevationPath {
  if (samples.length === 0) {
    return { line: '', area: '', minEl: 0, maxEl: 0 };
  }

  const maxDistanceM = samples[samples.length - 1].distanceM;
  const elevations = samples.map((s) => s.elevationM);
  const minEl = Math.min(...elevations);
  const maxEl = Math.max(...elevations);
  const elRange = maxEl - minEl;

  const points = samples.map((sample) => {
    const x = maxDistanceM === 0 ? 0 : (sample.distanceM / maxDistanceM) * width;
    const y =
      elRange === 0
        ? height / 2
        : height - ((sample.elevationM - minEl) / elRange) * height;
    return `${round(x)} ${round(y)}`;
  });

  const line = `M ${points.join(' L ')}`;
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;

  return { line, area, minEl, maxEl };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
