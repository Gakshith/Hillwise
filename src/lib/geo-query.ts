/** True when a place query is worth sending to geocoding (≥3 non-whitespace chars). */
export function queryIsSearchable(q: string): boolean {
  return q.trim().length >= 3;
}
