import { useColorScheme } from 'nativewind';

const INK = '#17202E';
const WHITE = '#FFFFFF';

/** color: the paint. on: text on it, at least 4.5 to 1. */
export type Paint = { color: string; on: string };

const PAINTS: Record<'light' | 'dark', Paint[]> = {
  light: [
    { color: '#F6B91E', on: INK },
    { color: '#2B57A6', on: WHITE },
    { color: '#B93A22', on: WHITE },
    { color: '#2F6B45', on: WHITE },
    { color: '#7A3E8C', on: WHITE },
  ],
  dark: [
    { color: '#E5AA17', on: INK },
    { color: '#3F6EC2', on: WHITE },
    { color: '#C44A31', on: WHITE },
    { color: '#38805A', on: WHITE },
    { color: '#9152A5', on: WHITE },
  ],
};

export function usePaints(): Paint[] {
  const { colorScheme = 'light' } = useColorScheme();
  return PAINTS[colorScheme];
}

/**
 * The paint an apartment keeps everywhere. It only tells apartments apart, it never rates them.
 * others: the remaining paints, so the score boards never blend into the apartment's own.
 * shortcut: the sixth apartment repeats the first paint; store a paint per apartment if that confuses.
 */
export function usePaint(apartmentId: number): { own: Paint; others: Paint[] } {
  const paints = usePaints();
  const i = (apartmentId - 1) % paints.length;
  return { own: paints[i], others: [...paints.slice(i + 1), ...paints.slice(0, i)] };
}
