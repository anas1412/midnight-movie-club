export interface Given {
  bytes: number;
  long: number;
  width: number; height: number;
  plays: boolean;
  up: number;
  free: number;
}
export type Plan = { copy: true; size: number } | { copy: false; rate: number; height: number; size: number };

export const SOUND = 192_000;
const MOST = 12_000_000, CLEAN: [number, number][] = [[1080, 6_000_000], [720, 3_000_000], [480, 1_200_000]];
const LEAST = 700_000;
const SHARE = 0.75;

export function planFor(g: Given): Plan | null {
  const most = Math.min(MOST, g.up * SHARE, (g.free * 0.95 * 8) / g.long), whole = (g.bytes * 8) / g.long;
  if (g.plays && whole <= most) return { copy: true, size: Math.min(g.free, Math.ceil(g.bytes * 1.05 + 4e6)) };
  const lines = Math.max(g.height, (g.width * 9) / 16), tall = CLEAN.find(([h]) => lines > h * 0.8) ?? CLEAN.at(-1)!;
  const rate = Math.floor(Math.min(tall[1], most / 1.2 - SOUND));
  if (rate < LEAST) return null;
  const fits = (CLEAN.find(([h, r]) => h <= tall[0] && rate >= r * 0.6) ?? CLEAN.at(-1)!)[0];
  const height = 2 * Math.round((g.height * Math.min(1, fits / lines)) / 2);
  return { copy: false, rate, height, size: Math.min(g.free, Math.ceil(((rate * 1.3 + SOUND) * g.long) / 8 + 4e6)) };
}
