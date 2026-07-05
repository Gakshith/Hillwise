// Pure rider-stats logic. No I/O — unit-tested without mocks.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Epoch (1970-01-01) is a Thursday, so these buckets run Thu→Wed. Absolute
// alignment doesn't matter for a streak — only that buckets are consistent.
function weekIndex(ms: number): number {
  return Math.floor(ms / WEEK_MS);
}

/** Consecutive weeks (incl. current, or last week as grace) with at least one ride. */
export function weekStreak(rideDates: string[], now: Date = new Date()): number {
  const weeks = new Set(rideDates.map((d) => weekIndex(Date.parse(d))));
  const current = weekIndex(now.getTime());
  let start: number;
  if (weeks.has(current)) start = current;
  else if (weeks.has(current - 1)) start = current - 1;
  else return 0;

  let count = 0;
  for (let w = start; weeks.has(w); w--) count++;
  return count;
}

/** "1h 30m" / "45m" / "0m" from seconds. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60); // floor: never show "60m"
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
