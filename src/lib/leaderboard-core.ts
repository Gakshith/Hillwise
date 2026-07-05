// Pure leaderboard math: local week boundaries, labels, dense ranking, gaps.
// Dependency-free so jest runs it without mocking supabase.

export type LeaderRow = {
  userId: string; name: string; avatarUrl: string | null;
  distanceM: number; ascentM: number; rides: number;
};
export type RankedRider = LeaderRow & { rank: number };

export function startOfWeek(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = d.getDay(); // 0=Sun..6=Sat
  const backToMonday = (dow + 6) % 7; // Mon->0, Sun->6
  d.setDate(d.getDate() - backToMonday);
  return d;
}

export function addWeeks(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n * 7);
  return out;
}

function shortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function weekLabel(weekStart: Date, now: Date): string {
  if (startOfWeek(now).getTime() === weekStart.getTime()) return 'This week';
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);
  return `${shortDate(weekStart)} – ${shortDate(end)}`;
}

export function rankRiders(rows: LeaderRow[]): RankedRider[] {
  const sorted = [...rows].sort(
    (a, b) => b.distanceM - a.distanceM || a.name.localeCompare(b.name),
  );
  let rank = 0;
  let prevDist = Infinity;
  return sorted.map((r) => {
    if (r.distanceM < prevDist) { rank += 1; prevDist = r.distanceM; }
    return { ...r, rank };
  });
}

export function gapToLeaderM(ranked: RankedRider[], userId: string): number | null {
  if (ranked.length === 0) return null;
  const me = ranked.find((r) => r.userId === userId);
  if (!me) return null;
  return ranked[0].distanceM - me.distanceM;
}
