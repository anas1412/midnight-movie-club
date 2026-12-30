import { hit, inCheck, kingOf, legal, play, reaches, sameAs, type Colour, type Position } from './chess';

export const LEVELS = [{ name: 'Gentle', deep: 1, loose: 90 }, { name: 'Fair', deep: 2, loose: 25 }, { name: 'Sharp', deep: 12, loose: 0 }] as const;
const WORTH = [0, 100, 320, 335, 500, 950, 0], LOST = 30000, NEAR_LOST = LOST - 200, THINKS = 1100;
const rows = (s: string): number[] => s.trim().split(/\s+/).map(Number);
const PLACES = [[], rows('0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 10 10 20 30 30 20 10 10 5 5 10 26 26 10 5 5 0 0 0 22 22 0 0 0 5 -5 -10 0 0 -10 -5 5 5 10 10 -22 -22 10 10 5 0 0 0 0 0 0 0 0'),
  rows('-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 10 15 15 10 0 -30 -30 5 15 20 20 15 5 -30 -30 0 15 20 20 15 0 -30 -30 5 10 15 15 10 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -40 -30 -30 -30 -30 -40 -50'),
  rows('-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 10 10 5 0 -10 -10 5 5 10 10 5 5 -10 -10 0 10 10 10 10 0 -10 -10 10 10 10 10 10 10 -10 -10 8 0 0 0 0 8 -10 -20 -10 -10 -10 -10 -10 -10 -20'),
  rows('0 0 0 0 0 0 0 0 5 10 10 10 10 10 10 5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 0 0 0 6 6 0 0 0'),
  rows('-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 0 0 5 5 5 5 0 -5 -10 5 5 5 5 5 0 -10 -10 0 5 0 0 0 0 -10 -20 -10 -10 -5 -5 -10 -10 -20'),
  rows('-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -20 -20 -20 -20 -10 20 20 0 0 0 0 20 20 20 32 10 0 0 8 34 20')];
const LATE = rows('-50 -40 -30 -20 -20 -30 -40 -50 -30 -20 -10 0 0 -10 -20 -30 -30 -10 20 30 30 20 -10 -30 -30 -10 30 40 40 30 -10 -30 -30 -10 30 40 40 30 -10 -30 -30 -10 20 30 30 20 -10 -30 -30 -30 0 0 0 0 -30 -30 -50 -30 -30 -30 -30 -30 -30 -50');

export function weigh({ board, turn }: Position): number {
  let sum = 0, men = 0;
  for (let s = 0; s < 64; s++) { const k = Math.abs(board[s]); if (k > 1 && k < 6) men += WORTH[k]; }
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p) continue;
    const k = Math.abs(p), at = p > 0 ? s ^ 56 : s;
    sum += Math.sign(p) * (WORTH[k] + (k === 6 && men < 2600 ? LATE : PLACES[k])[at]);
  }
  return turn ? -sum : sum;
}

class Late extends Error {}
export interface Thought { move: number; score: number }
export function ponder(at: Position, deepest: number, until: () => boolean = () => false, before: readonly string[] = []): Thought[] {
  const good = new Map<string, number>(), been = new Set(before);
  let steps = 0;
  const value = (p: Position, n: number): number => { const took = Math.abs(p.board[(n >> 6) & 63]); return (took ? WORTH[took] * 10 - WORTH[Math.abs(p.board[n & 63])] + 10000 : 0) + (n >> 12 === 1 ? 9000 : 0); };
  const sorted = (p: Position, list: number[], first = -1): number[] => list.map((n) => [n, n === first ? 1e6 : value(p, n)] as const).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const stands = (p: Position, turn: Colour): boolean => !hit(p.board, kingOf(p.board, turn), p.turn);
  const settle = (p: Position, low: number, high: number): number => {
    if ((++steps & 511) === 0 && until()) throw new Late();
    const still = weigh(p);
    if (still >= high) return still;
    low = Math.max(low, still);
    for (const n of sorted(p, reaches(p, true))) {
      const q = play(p, n);
      if (!stands(q, p.turn)) continue;
      const v = -settle(q, -high, -low);
      if (v >= high) return v;
      low = Math.max(low, v);
    }
    return low;
  };
  const search = (p: Position, left: number, low: number, high: number, ply: number): number => {
    if ((++steps & 511) === 0 && until()) throw new Late();
    if (p.quiet >= 100) return 0;
    const check = inCheck(p);
    if (left <= 0 && !check) return settle(p, low, high);
    const key = `${String.fromCharCode(...p.board.map((b) => b + 7))}${p.turn}`;
    let best = -Infinity, chosen = -1;
    for (const n of sorted(p, reaches(p), good.get(key))) {
      const q = play(p, n);
      if (!stands(q, p.turn)) continue;
      const v = -search(q, left - 1 + (check ? 0.5 : 0), -high, -low, ply + 1);
      if (v > best) { best = v; chosen = n; }
      low = Math.max(low, v);
      if (low >= high) break;
    }
    if (chosen < 0) return check ? ply - LOST : 0;
    if (good.size < 200000) good.set(key, chosen);
    return best;
  };
  let all: Thought[] = legal(at).map((move) => ({ move, score: 0 }));
  if (all.length < 2) return all;
  all.sort((a, b) => value(at, b.move) - value(at, a.move));
  try {
    for (let deep = 1; deep <= deepest; deep++) {
      const next: Thought[] = [];
      let low = -Infinity;
      for (const { move } of all) {
        const q = play(at, move), slack = deepest < 4 ? 200 : 0, v = been.has(sameAs(q)) ? -20 : -search(q, deep - 1, -Infinity, -(low - slack), 1);
        next.push({ move, score: v }); low = Math.max(low, v);
      }
      all = next.sort((a, b) => b.score - a.score);
      if (all[0].score > NEAR_LOST) break;
    }
  } catch (e) { if (!(e instanceof Late)) throw e; }
  return all;
}

export function choose(at: Position, level: number, before: readonly string[] = [], clock: () => number = () => performance.now(), any: () => number = Math.random): number {
  const { deep, loose } = LEVELS[level], from = clock(), all = ponder(at, deep, () => clock() - from > THINKS, before);
  if (!all.length) return -1;
  if (!loose || all[0].score > NEAR_LOST) return all[0].move;
  return all.map((t) => ({ ...t, score: t.score + any() * loose })).sort((a, b) => b.score - a.score)[0].move;
}
