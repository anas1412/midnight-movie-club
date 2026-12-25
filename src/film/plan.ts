/** What is known of a film and of the way there. */
export interface Given {
  bytes: number;
  /** Seconds. */
  long: number;
  width: number; height: number;
  /** Every browser can play its picture as it is. */
  plays: boolean;
  /** What this line sends, in bits a second. */
  up: number;
  /** What the store has room for, in bytes. */
  free: number;
}
/** How it is sent: as it is, or made again at `rate` bits a second and at most `height` lines. `size` is what it may come to. */
export type Plan = { copy: true; size: number } | { copy: false; rate: number; height: number; size: number };

/** Sound that is made again, in bits a second. */
export const SOUND = 192_000;
/** The most a film may take in all, and what each height needs to look clean in H.264. */
const MOST = 12_000_000, CLEAN: [number, number][] = [[1080, 6_000_000], [720, 3_000_000], [480, 1_200_000]];
/** Less than this is not worth watching. */
const LEAST = 700_000;
/** Of what the line can carry, how much is used: voices go the same way. */
const SHARE = 0.75;

/**
 * As it is wherever that can be sent faster than it is watched, since nothing looks better. Otherwise made
 * again as fine as the line and the store allow. Null when that would be no picture at all.
 */
export function planFor(g: Given): Plan | null {
  const most = Math.min(MOST, g.up * SHARE, (g.free * 0.95 * 8) / g.long), whole = (g.bytes * 8) / g.long;
  if (g.plays && whole <= most) return { copy: true, size: Math.min(g.free, Math.ceil(g.bytes * 1.05 + 4e6)) };
  // A wide film has fewer lines than others of its size.
  const lines = Math.max(g.height, (g.width * 9) / 16), tall = CLEAN.find(([h]) => lines > h * 0.8) ?? CLEAN.at(-1)!;
  // The makers of pictures go over what they are told by up to a fifth.
  const rate = Math.floor(Math.min(tall[1], most / 1.2 - SOUND));
  if (rate < LEAST) return null;
  // Too thin for its size, a picture falls apart: a smaller one holds.
  const fits = (CLEAN.find(([h, r]) => h <= tall[0] && rate >= r * 0.6) ?? CLEAN.at(-1)!)[0];
  const height = 2 * Math.round((g.height * Math.min(1, fits / lines)) / 2);
  return { copy: false, rate, height, size: Math.min(g.free, Math.ceil(((rate * 1.3 + SOUND) * g.long) / 8 + 4e6)) };
}
