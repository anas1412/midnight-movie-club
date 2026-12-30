export type Way = 'left' | 'right' | 'forward' | 'back';
export interface Edges { left: number; right: number; top: number; bottom: number }

const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);

export function nearest<T>(from: Edges, all: readonly T[], edges: (one: T) => Edges, way: Way): T | undefined {
  const midX = (from.left + from.right) / 2, midY = (from.top + from.bottom) / 2, across = way === 'left' || way === 'right', sign = way === 'right' || way === 'back' ? 1 : -1;
  let best: T | undefined, least = Infinity;
  for (const one of all) {
    const e = edges(one), dx = (e.left + e.right) / 2 - midX, dy = (e.top + e.bottom) / 2 - midY;
    if (across ? dx * sign <= 1 || overlap(from.top, from.bottom, e.top, e.bottom) <= 0 : dy * sign <= 1 || overlap(from.top, from.bottom, e.top, e.bottom) > 0) continue;
    const cost = across ? dx * sign : (sign > 0 ? e.top - from.bottom : from.top - e.bottom) * 4 + Math.abs(dx);
    if (cost < least) { least = cost; best = one; }
  }
  return best;
}
