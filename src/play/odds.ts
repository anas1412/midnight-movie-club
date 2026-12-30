import { rankOf, total, type Move } from './cards';

type Left = readonly number[];
export interface Advice { best: Exclude<Move, 'deal' | 'more' | 'less'>; breaks: number; wins: number; loses: number; doubled: number }

const worth = (i: number): number => i + 1;
const countOf = (left: Left): number => left.reduce((a, b) => a + b, 0);
const without = (left: Left, i: number): number[] => { const next = [...left]; next[i]--; return next; };
const pip = (card: number): number => Math.min(9, rankOf(card));

const NATURAL = 5, OVER = 6;
export function houseEnds(up: number, left: Left): number[] {
  const ends = [0, 0, 0, 0, 0, 0, 0];
  const draw = (hard: number, ace: boolean, cards: number, pack: number[], all: number, chance: number): void => {
    const soft = ace && hard + 10 <= 21, points = soft ? hard + 10 : hard;
    if (cards > 1 && points >= 17) { ends[points > 21 ? OVER : cards === 2 && points === 21 ? NATURAL : points - 17] += chance; return; }
    for (let i = 0; i < 10; i++) {
      const n = pack[i];
      if (!n) continue;
      pack[i]--;
      draw(hard + worth(i), ace || i === 0, cards + 1, pack, all - 1, (chance * n) / all);
      pack[i]++;
    }
  };
  draw(worth(up), up === 0, 1, [...left], countOf(left), 1);
  return ends;
}

export function advise(mine: readonly number[], up: number, seen: readonly number[], canDouble: boolean): Advice {
  const left = Array.from({ length: 10 }, (_, i) => (i === 9 ? 16 : 4));
  for (const c of [...mine, up, ...seen]) left[pip(c)]--;
  const upPip = pip(up), ends = new Map<string, number[]>(), hits = new Map<string, number>();
  const end = (pack: Left): number[] => { const key = pack.join(); let e = ends.get(key); if (!e) ends.set(key, (e = houseEnds(upPip, pack))); return e; };
  const pays = (points: number, pack: Left): number => { const e = end(pack); let v = e[OVER] - e[NATURAL]; for (let i = 0; i < 5; i++) v += e[i] * Math.sign(points - 17 - i); return v; };
  const stay = (points: number, pack: Left): number => (points > 21 ? -1 : pays(points, pack));
  const pointsOf = (hard: number, ace: boolean): number => (ace && hard + 10 <= 21 ? hard + 10 : hard);
  const hit = (hard: number, ace: boolean, pack: Left): number => {
    const key = `${hard}${ace}${pack.join()}`, had = hits.get(key);
    if (had !== undefined) return had;
    const all = countOf(pack);
    let v = 0;
    for (let i = 0; i < 10; i++) if (pack[i]) {
      const h = hard + worth(i), a = ace || i === 0, p = pointsOf(h, a), chance = pack[i] / all;
      if (h > 21) { v -= chance; continue; }
      const rest = without(pack, i), stays = stay(p, rest);
      v += chance * (p === 21 || (p >= 17 && !(a && h + 10 <= 21)) ? stays : Math.max(stays, hit(h, a, rest)));
    }
    hits.set(key, v);
    return v;
  };
  const hard = mine.reduce((n, c) => n + worth(pip(c)), 0), ace = mine.some((c) => rankOf(c) === 0), { points } = total(mine), all = countOf(left), now = end(left);
  let breaks = 0, twice = 0, doubled = 0;
  for (let i = 0; i < 10; i++) if (left[i]) {
    const h = hard + worth(i), chance = left[i] / all;
    if (h > 21) { breaks += chance; twice -= chance; continue; }
    const p = pointsOf(h, ace || i === 0), rest = without(left, i), e = end(rest);
    twice += chance * pays(p, rest);
    doubled += chance * (e[OVER] + e.slice(0, 5).reduce((n, q, k) => n + (p > 17 + k ? q : 0), 0));
  }
  const stand = stay(points, left), take = hit(hard, ace, left);
  let wins = now[OVER], loses = now[NATURAL];
  for (let i = 0; i < 5; i++) { if (points > 17 + i) wins += now[i]; else if (points < 17 + i) loses += now[i]; }
  return { best: canDouble && 2 * twice > Math.max(stand, take) ? 'double' : take > stand ? 'hit' : 'stand', breaks, wins, loses, doubled };
}
