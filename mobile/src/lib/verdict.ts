import type { RentRange } from './api';

/** Whole euros, as shown, so the verdict never disagrees with the numbers next to it. The bounds count as within. */
export function rentVerdict(askingCents: number, range: RentRange): 'above' | 'within' | 'below' {
  const [asking, low, high] = [askingCents, range.lowCents, range.highCents].map((c) => Math.round(c / 100));
  return asking > high ? 'above' : asking < low ? 'below' : 'within';
}
