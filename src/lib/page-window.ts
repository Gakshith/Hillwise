// Returns 1-indexed page tokens to render given a 0-indexed current page.
// First and last page always shown; the current page (with edge expansion near
// the ends) sits between, gaps collapsed to a single ellipsis.
export function pageWindow(current: number, pageCount: number): (number | 'ellipsis')[] {
  const cur = current + 1; // to 1-indexed
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, i) => i + 1);

  let lo: number;
  let hi: number;
  if (cur <= 3) {
    lo = 2;
    hi = 3;
  } else if (cur >= pageCount - 2) {
    lo = pageCount - 2;
    hi = pageCount - 1;
  } else {
    lo = cur;
    hi = cur;
  }

  const out: (number | 'ellipsis')[] = [1];
  if (lo > 2) out.push('ellipsis');
  for (let p = lo; p <= hi; p++) out.push(p);
  if (hi < pageCount - 1) out.push('ellipsis');
  out.push(pageCount);
  return out;
}
