import type { RentRange, Suitability } from './api';

/** Whole euros, as shown, so the verdict never disagrees with the numbers next to it. The bounds count as within. */
export function rentVerdict(askingCents: number, range: RentRange): 'above' | 'within' | 'below' {
  const [asking, low, high] = [askingCents, range.lowCents, range.highCents].map((c) => Math.round(c / 100));
  return asking > high ? 'above' : asking < low ? 'below' : 'within';
}

/** From the score as shown, so 6.95 (shown as 7.0) is a good fit. */
export function scoreVerdict(score: number): 'good' | 'partial' | 'poor' {
  const shown = Number(score.toFixed(1));
  return shown >= 7 ? 'good' : shown >= 4 ? 'partial' : 'poor';
}

/** How many components the score is based on; null when it is based on all of them. */
export function partialBasis({ components }: Suitability): { n: number; total: number } | null {
  const n = components.filter((c) => c.value != null).length;
  return n < components.length ? { n, total: components.length } : null;
}

/** Index of the better of two values; null for a tie or when either is unknown. */
export function betterIndex(values: [number | null, number | null], better: 'lower' | 'higher'): 0 | 1 | null {
  const [a, b] = values;
  if (a == null || b == null || a === b) return null;
  return a < b === (better === 'lower') ? 0 : 1;
}
