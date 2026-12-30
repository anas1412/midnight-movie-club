import { canEverMate, follow, INTO, MOST_PACKED, now, type Colour, type Line } from './chess';

export type Pays = 'house' | 'chips' | 'coins';
export const PAYS: readonly Pays[] = ['house', 'chips', 'coins'];
export const STAKES = [10, 20, 50] as const, MINUTES = [3, 5, 10, 30] as const, LENT = 1000, LONGEST = 1000;
export const ASKS = ['ready', 'more', 'less', 'longer', 'shorter', 'move', 'resign', 'draw', 'again', 'kind', 'stir', 'lend'] as const;
export type Ask = (typeof ASKS)[number];
export type How = 'mate' | 'stalemate' | 'material' | 'thrice' | 'fifty' | 'time' | 'unwinnable' | 'resign' | 'agreed' | 'off';
const HOWS: readonly How[] = ['mate', 'stalemate', 'material', 'thrice', 'fifty', 'time', 'unwinnable', 'resign', 'agreed', 'off'];
export interface Chair { chips: number; ready: boolean; bet: number; back: number | null; wins: number }
export interface Match {
  pays: Pays; look: number; game: number;
  sides: [Chair | null, Chair | null];
  white: 0 | 1; moves: number[]; on: boolean;
  stake: number; minutes: number; left: [number, number]; offer: -1 | 0 | 1;
  ends: { how: How; won: -1 | 0 | 1 } | null;
}
export const emptyMatch = (pays: Pays = 'chips'): Match => ({ pays, look: 0, game: 0, sides: [null, null], white: 0, moves: [], on: false, stake: STAKES[0], minutes: 10, left: [600, 600], offer: -1, ends: null });
export const newChair = (chips = LENT): Chair => ({ chips, ready: false, bet: 0, back: null, wins: 0 });
export const lineOf = (m: Match): Line => follow(m.moves)!;
export const colourAt = (m: Match, chair: number): Colour => (m.white === chair ? 0 : 1);
export const chairOf = (m: Match, colour: Colour): 0 | 1 => (colour === 0 ? m.white : ((1 - m.white) as 0 | 1));
export const turnOf = (m: Match): 0 | 1 => chairOf(m, (m.moves.length % 2) as Colour);
export const both = (m: Match): boolean => m.sides.every((s) => s);
export const alone = (m: Match): boolean => m.sides.filter((s) => s).length === 1;

export function mayAsk(m: Match, i: number, what: Ask, spot = 0): boolean {
  const s = m.sides[i];
  if (!s) return false;
  if (what === 'stir') return m.pays !== 'house';
  if (what === 'lend') return !m.on;
  if (what === 'kind') return !m.on && m.pays !== 'house';
  if (what === 'again') return alone(m) && !m.on && m.moves.length > 0;
  if (what === 'move') return (m.on ? turnOf(m) === i : alone(m)) && !!lineOf(m).can.includes(spot);
  if (what === 'resign') return m.on;
  if (what === 'draw') return m.on && m.offer !== i;
  if (m.on || !both(m)) return false;
  if (what === 'ready') return s.chips >= m.stake;
  const list: readonly number[] = what === 'more' || what === 'less' ? STAKES : MINUTES, at = list.indexOf(what === 'more' || what === 'less' ? m.stake : m.minutes) + (what === 'more' || what === 'longer' ? 1 : -1);
  return at >= 0 && at < list.length && (what !== 'more' || s.chips >= list[at]);
}

export class Arbiter {
  match: Match;
  constructor(pays: Pays = 'chips', private referees: () => boolean = () => this.match.pays === 'house') { this.match = emptyMatch(pays); }

  save(): Match { return structuredClone(this.match); }
  load(m: Match): this { this.match = structuredClone(m); return this; }
  get rest(): number | null { return this.match.on ? Math.max(0, this.match.left[turnOf(this.match)]) : null; }

  sit(i: number, chips = LENT): boolean {
    const m = this.match;
    if ((i !== 0 && i !== 1) || m.sides[i]) return false;
    m.sides[i] = newChair(chips); this.clear();
    if (alone(m)) m.white = i; else m.white = (m.game % 2) as 0 | 1;
    return true;
  }
  rise(i: number): boolean {
    const m = this.match;
    if (!m.sides[i]) return false;
    if (m.on) this.move(i, 'resign');
    m.sides[i] = null; this.clear();
    if (alone(m)) m.white = m.sides[0] ? 0 : 1;
    else if (m.pays === 'coins') { m.pays = 'chips'; m.look++; }
    return true;
  }
  seat(taken: readonly boolean[]): boolean {
    let changed = false;
    for (const i of [0, 1]) if (taken[i] !== !!this.match.sides[i]) changed = (taken[i] ? this.sit(i) : this.rise(i)) || changed;
    return changed;
  }
  private clear(): void {
    const m = this.match;
    m.moves = []; m.ends = null; m.offer = -1; m.left = [m.minutes * 60, m.minutes * 60];
    for (const s of m.sides) if (s) { s.ready = false; s.bet = 0; s.back = null; }
  }

  move(i: number, what: Ask, spot = 0): boolean {
    const m = this.match, s = m.sides[i];
    if (!s || !mayAsk(m, i, what, spot)) return false;
    if (what === 'stir') m.look++;
    else if (what === 'kind') { m.pays = m.pays === 'coins' ? 'chips' : 'coins'; m.look++; this.unready(); }
    else if (what === 'lend') { m.pays = m.pays === 'house' ? 'chips' : 'house'; m.look++; this.clear(); }
    else if (what === 'again') m.moves = [];
    else if (what === 'more' || what === 'less') { m.stake = STAKES[STAKES.indexOf(m.stake as 10) + (what === 'more' ? 1 : -1)]; this.unready(); }
    else if (what === 'longer' || what === 'shorter') { m.minutes = MINUTES[MINUTES.indexOf(m.minutes as 3) + (what === 'longer' ? 1 : -1)]; this.unready(); }
    else if (what === 'ready') { if (s.ready || !this.referees()) return false; s.ready = true; if (m.sides.every((o) => o?.ready)) this.begin(); }
    else if (what === 'resign') this.end('resign', (1 - i) as 0 | 1);
    else if (what === 'draw') { if (m.offer >= 0) this.end('agreed', -1); else m.offer = i as 0 | 1; }
    else {
      m.moves.push(spot);
      if (!m.on) return true;
      if (m.offer === 1 - i) m.offer = -1;
      const { finish } = lineOf(m);
      if (finish) this.end(finish, finish === 'mate' ? (i as 0 | 1) : -1); else if (m.moves.length >= LONGEST) this.end('fifty', -1);
    }
    return true;
  }
  private unready(): void { for (const s of this.match.sides) if (s) s.ready = false; }

  private begin(): void {
    const m = this.match;
    m.white = (m.game % 2) as 0 | 1; m.game++; m.moves = []; m.ends = null; m.offer = -1; m.on = true; m.left = [m.minutes * 60, m.minutes * 60];
    for (const s of m.sides) { s!.ready = false; s!.bet = m.stake; s!.back = null; s!.chips -= m.stake; }
  }
  private end(how: How, won: -1 | 0 | 1): void {
    const m = this.match;
    if (m.moves.length < 2 && how !== 'agreed') { how = 'off'; won = -1; }
    m.on = false; m.offer = -1; m.ends = { how, won };
    m.sides.forEach((s, i) => { s!.back = won < 0 ? s!.bet : won === i ? s!.bet * 2 : 0; s!.chips += s!.back; if (won === i) s!.wins++; });
    if (m.pays === 'house') for (const s of m.sides) if (s!.chips < STAKES[0]) s!.chips = LENT;
    while (m.stake > STAKES[0] && m.sides.some((s) => s!.chips < m.stake)) m.stake = STAKES[STAKES.indexOf(m.stake as 10) - 1];
  }

  tick(dt: number): boolean {
    const m = this.match;
    if (!m.on) return false;
    const i = turnOf(m), other = (1 - i) as 0 | 1;
    m.left[i] = Math.max(0, m.left[i] - dt);
    if (m.left[i] > 0) return false;
    if (canEverMate(now(lineOf(m)).board, colourAt(m, other))) this.end('time', other); else this.end('unwinnable', -1);
    return true;
  }
}

const whole = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isChair = (v: unknown): v is Chair => object(v) && whole(v.chips, 1e9) && typeof v.ready === 'boolean' && whole(v.bet, 1e6) && (v.back === null || whole(v.back, 2e6)) && whole(v.wins, 1e9);
const isTime = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 3600;
export function isMatch(v: unknown): v is Match {
  if (!object(v) || !PAYS.includes(v.pays as Pays) || !whole(v.look, 1e9) || !whole(v.game, 1e9) || !whole(v.white, 1) || typeof v.on !== 'boolean') return false;
  if (!Array.isArray(v.sides) || v.sides.length !== 2 || !v.sides.every((s) => s === null || isChair(s)) || (v.on && v.sides.includes(null))) return false;
  if (!STAKES.includes(v.stake as 10) || !MINUTES.includes(v.minutes as 3) || !Array.isArray(v.left) || v.left.length !== 2 || !v.left.every(isTime) || !(v.offer === -1 || whole(v.offer, 1))) return false;
  if (v.ends !== null && !(object(v.ends) && HOWS.includes(v.ends.how as How) && (v.ends.won === -1 || whole(v.ends.won, 1)) && !v.on)) return false;
  return Array.isArray(v.moves) && v.moves.length <= LONGEST && v.moves.every((n) => whole(n, MOST_PACKED) && n >> 12 <= INTO.length) && follow(v.moves as number[]) !== null;
}
