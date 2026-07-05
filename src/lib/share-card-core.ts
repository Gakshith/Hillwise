// Pure share-card model builder. Dependency-free: the static-map URL builder is
// injected so jest can test this without expo/env imports.

export type ShareCardStat = { label: string; value: string };
export type ShareCardModel = {
  mapUrl: string | null;
  title: string;
  dateLine: string;
  riderName: string;
  stats: ShareCardStat[];
};

type LngLatIn = { lng: number; lat: number };

export type ShareCardInput = {
  title: string;
  startedAt: string; // ISO
  distanceM: number;
  durationS: number;
  ascentM: number;
  avgSpeedMps: number;
  coords: LngLatIn[];
  riderName: string | null;
  riderUsername: string | null;
};

const M_PER_MI = 1609.34;
const FT_PER_M = 3.28084;

function duration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60); // floor: never show "60m"
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function buildCardModel(
  input: ShareCardInput,
  mapUrlFor: (coords: LngLatIn[]) => string,
): ShareCardModel {
  const mi = input.distanceM / M_PER_MI;
  const ft = Math.round(input.ascentM * FT_PER_M);
  const mph = input.avgSpeedMps * 2.23694;
  return {
    mapUrl: input.coords.length >= 2 ? mapUrlFor(input.coords) : null,
    title: input.title,
    dateLine: new Date(input.startedAt).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric',
    }),
    riderName: input.riderName || input.riderUsername || 'A rider',
    stats: [
      { label: 'Distance', value: `${mi.toFixed(1)} mi` },
      { label: 'Time', value: duration(input.durationS) },
      { label: 'Elev Gain', value: `${ft.toLocaleString('en-US')} ft` },
      { label: 'Avg Speed', value: `${mph.toFixed(1)} mph` },
    ],
  };
}
