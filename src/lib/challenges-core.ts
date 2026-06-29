// Pure challenge logic — progress %, leaderboard ranking, target formatting.
// No I/O; unit-tested without mocks.
import { metersToFeet, metersToMiles } from '@/lib/units';

export type ChallengeType = 'distance' | 'elevation' | 'rides';

export function progressPercent(progress: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(100, (progress / target) * 100));
}

export type RankInput = { userId: string; progress: number };
export type Ranked = RankInput & { rank: number };

/** Sort by progress desc; ties share the lower rank (standard competition ranking). */
export function rankParticipants(rows: RankInput[]): Ranked[] {
  const sorted = [...rows].sort((a, b) => b.progress - a.progress);
  let lastProgress = Number.NaN;
  let lastRank = 0;
  return sorted.map((row, i) => {
    const rank = row.progress === lastProgress ? lastRank : i + 1;
    lastProgress = row.progress;
    lastRank = rank;
    return { ...row, rank };
  });
}

/** Human target for a challenge: "100 mi", "10,000 ft", "12 rides". */
export function formatTarget(type: ChallengeType, target: number): string {
  switch (type) {
    case 'distance':
      return `${Math.round(metersToMiles(target)).toLocaleString()} mi`;
    case 'elevation':
      return `${Math.round(metersToFeet(target)).toLocaleString()} ft`;
    case 'rides':
      return `${target} rides`;
  }
}
