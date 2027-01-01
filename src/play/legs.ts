import { RINGS, SECTORS } from './board';
import { isBacked, STAKES, type Backed } from './pays';

export interface Bed { n: number; times: 0 | 1 | 2 | 3 }
export interface Dart { x: number; y: number }
export interface Thrower { who: number; left: number; legs: number; last: number | null; chips: number; ready: boolean }
export interface Bet { leg: number; staked: number; winner: number | null }
export type Ends = 'bust' | 'won' | null;
export interface Match extends Backed { from: 301 | 501; sides: (Thrower | null)[]; turn: number; darts: Dart[]; start: number; ends: Ends; thrown: number; serial: number; best: { who: number; score: number } | null; leg: number; stake: number; bet: Bet | null; knock?: { who: number; no: boolean } }

export const ORDERS = ['join', 'throw', 'fetch', 'swap', 'leave', 'more', 'less', 'ready', 'stir', 'let', 'refuse'] as const;
export type Order = (typeof ORDERS)[number];
export const FINE = 10000, FAR = { x: 0.29, y: 0.33 }, FETCHED = 30, IDLE = 60;
export { STAKES as BETS };
const ACROSS = FAR.x * 2 * FINE + 1, DOWN = FAR.y * 2 * FINE + 1;
export const spotOf = ({ x, y }: Dart): number => (x + FAR.x * FINE) * DOWN + y + FAR.y * FINE;
export const dartAt = (spot: number): Dart => ({ x: Math.floor(spot / DOWN) % ACROSS - FAR.x * FINE, y: (spot % DOWN) - FAR.y * FINE });
const { hypot, atan2, round, PI, sin, cos } = Math, STEP = PI / 10;

export const worth = (b: Bed): number => b.n * b.times;
export function bedAt(x: number, y: number): Bed {
  const r = hypot(x, y), n = SECTORS[(round(atan2(x, y) / STEP) + 20) % 20];
  if (r <= RINGS.bull) return { n: 25, times: 2 };
  if (r <= RINGS.outer) return { n: 25, times: 1 };
  if (r > RINGS.double[1]) return { n: 0, times: 0 };
  return { n, times: r >= RINGS.double[0] ? 2 : r >= RINGS.treble[0] && r <= RINGS.treble[1] ? 3 : 1 };
}
export function middleOf(b: Bed): Dart {
  if (!b.times || (b.n === 25 && b.times === 2)) return { x: 0, y: 0 };
  if (b.n === 25) return { x: 0, y: -(RINGS.bull + RINGS.outer) / 2 };
  const a = SECTORS.indexOf(b.n as 20) * STEP, r = b.times === 3 ? (RINGS.treble[0] + RINGS.treble[1]) / 2 : b.times === 2 ? (RINGS.double[0] + RINGS.double[1]) / 2 : (RINGS.treble[1] + RINGS.double[0]) / 2;
  return { x: sin(a) * r, y: cos(a) * r };
}
export const shortOf = (b: Bed): string => (!b.times ? '0' : b.n === 25 ? (b.times === 2 ? 'Bull' : '25') : `${['', '', 'D', 'T'][b.times]}${b.n}`);
export const longOf = (b: Bed): string => (!b.times ? 'nothing' : b.n === 25 ? (b.times === 2 ? 'the bull' : 'the ring round the bull') : `${['', '', 'double ', 'treble '][b.times]}${b.n}`);

const DOUBLES: Bed[] = [...SECTORS.map((n): Bed => ({ n, times: 2 })), { n: 25, times: 2 }];
const FIRST: Bed[] = [...SECTORS.map((n): Bed => ({ n, times: 1 })), { n: 25, times: 1 }, ...SECTORS.map((n): Bed => ({ n, times: 3 })), ...DOUBLES];
const hard = (b: Bed): number => (b.n === 25 ? (b.times === 2 ? 7 : 4) : b.times === 1 ? 0 : b.times === 3 ? 4 - b.n / 20 : 6);
const known = new Map<string, readonly Bed[] | null>();
export function finish(left: number, darts: number): readonly Bed[] | null {
  if (left < 1 || left > 180 || darts < 1) return null;
  const key = `${left}/${darts}`, had = known.get(key);
  if (had !== undefined) return had;
  const cost = (way: readonly Bed[]): number => way.reduce((s, b) => s + hard(b), way.length * 20);
  let best: readonly Bed[] | null = null;
  const last = FIRST.filter((b) => worth(b) === left).sort((a, b) => hard(a) - hard(b))[0];
  if (last) best = [last];
  else for (const b of FIRST) { const rest = finish(left - worth(b), darts - 1), way = rest && [b, ...rest]; if (way && (!best || cost(way) < cost(best))) best = way; }
  known.set(key, best);
  return best;
}
export function advise(left: number, darts: number): { at: Bed; way: readonly Bed[] | null } {
  const way = finish(left, darts);
  if (way) return { at: way[0], way };
  if (left <= 60) { const later = finish(left, 3); if (later) return { at: later[0], way: null }; }
  return { at: { n: 20, times: 3 }, way: null };
}

export const seatOf = (m: Match, who: number): number => m.sides.findIndex((s) => s?.who === who);
export const bedOf = (d: Dart): Bed => bedAt(d.x / FINE, d.y / FINE);
export const visit = (m: Match): number => m.start - (m.sides[m.turn]?.left ?? m.start);
export const mustFetch = (m: Match): boolean => m.ends !== null || m.darts.length === 3;
export const NOBODY = -1;
export const isOn = (m: Match): boolean => m.bet?.winner === null;
export const inPair = (m: Match): boolean => m.sides.every((s) => s !== null);
export const agreeing = (m: Match): boolean => inPair(m) && !isOn(m) && !mustFetch(m);
export const emptyMatch = (): Match => ({ look: 0, leg: 0, stake: STAKES[0], bet: null, from: 501, sides: [null, null], turn: 0, darts: [], start: 501, ends: null, thrown: 0, serial: 0, best: null });

export function mayOrder(m: Match, who: number, what: Order): boolean {
  const at = seatOf(m, who);
  if (what === 'join') return at < 0 && m.sides.includes(null) && !m.knock;
  if (at < 0) return what === 'leave' && m.knock?.who === who;
  if (what === 'leave' || what === 'stir') return true;
  if (what === 'let' || what === 'refuse') return !inPair(m) && m.knock?.no === false;
  if (what === 'swap') return !m.thrown && !isOn(m);
  if (what === 'more') return agreeing(m) && m.stake < STAKES[STAKES.length - 1];
  if (what === 'less') return agreeing(m) && m.stake > STAKES[0];
  if (what === 'ready') return agreeing(m) && !m.sides[at]!.ready && m.stake <= m.sides[at]!.chips;
  return (!inPair(m) || isOn(m) || what === 'fetch') && m.turn === at && (what === 'fetch') === mustFetch(m);
}

export interface Marked { match: Match; first: number; idle: number }
export class Marker {
  match: Match;
  private first = 0;
  private idle = 0;
  constructor() { this.match = emptyMatch(); }
  save(): Marked { return structuredClone({ match: this.match, first: this.first, idle: this.idle }); }
  load(k: Marked): this { const { match, first, idle } = structuredClone(k); this.match = { ...emptyMatch(), ...match }; this.first = first; this.idle = idle; return this; }
  private get most(): number | null { const m = this.match; return !inPair(m) || !(isOn(m) || mustFetch(m)) ? null : mustFetch(m) ? FETCHED : IDLE; }
  get rest(): number | null { const { most } = this; return most === null ? null : Math.max(0, most - this.idle); }
  adopt(m: Match): void { this.match = structuredClone(m); this.first = m.turn; this.idle = 0; }

  arrives(who: number): boolean {
    const m = this.match;
    if (!mayOrder(m, who, 'join')) return false;
    if (!m.thrown || m.sides.every((s) => !s)) return this.order(who, 'join');
    m.knock = { who, no: false };
    return true;
  }
  order(who: number, what: Order, x = 0, y = 0): boolean {
    const m = this.match;
    if (!mayOrder(m, who, what)) return false;
    if (what !== 'stir') this.idle = 0;
    if (what === 'join') { m.sides[m.sides.indexOf(null)] = { who, left: m.from, legs: 0, last: null, chips: 0, ready: false }; m.bet = null; if (m.sides.every((s) => s)) this.deal(this.first); else this.deal(seatOf(m, who)); }
    else if (what === 'leave') this.drop(seatOf(m, who));
    else if (what === 'let') { const { who: guest } = m.knock!; delete m.knock; this.order(guest, 'join'); }
    else if (what === 'refuse') m.knock!.no = true;
    else if (what === 'stir') m.look++;
    else if (what === 'more' || what === 'less') { m.stake = STAKES[STAKES.indexOf(m.stake as 10) + (what === 'more' ? 1 : -1)]; this.unready(); }
    else if (what === 'ready') { m.sides[seatOf(m, who)]!.ready = true; if (m.sides.every((s) => s?.ready)) { this.unready(); m.bet = { leg: ++m.leg, staked: m.stake, winner: null }; } }
    else if (what === 'swap') { m.from = m.from === 501 ? 301 : 501; this.deal(m.turn); }
    else if (what === 'fetch') this.next();
    else this.land({ x, y });
    return true;
  }

  forfeit(at: number): boolean { if (!isOn(this.match)) return false; this.wins(1 - at); return true; }
  callOff(): boolean { if (!isOn(this.match)) return false; this.match.bet!.winner = NOBODY; return true; }
  private unready(): void { for (const s of this.match.sides) if (s) s.ready = false; }
  private wins(at: number): void {
    const { bet } = this.match;
    if (bet?.winner === null) bet.winner = at;
  }

  private deal(turn: number): void {
    this.unready();
    const m = this.match;
    for (const s of m.sides) if (s) { s.left = m.from; s.last = null; }
    if (m.knock) m.knock.no = false;
    m.turn = this.first = turn; m.darts = []; m.ends = null; m.thrown = 0; m.start = m.from;
  }
  private land(d: Dart): void {
    const m = this.match, s = m.sides[m.turn]!, bed = bedOf(d), left = s.left - worth(bed);
    m.darts.push(d); m.thrown++; m.serial++;
    if (left < 0) { s.left = m.start; s.last = 0; m.ends = 'bust'; return; }
    s.left = left;
    if (left && m.darts.length < 3) return;
    s.last = m.start - left;
    if (!m.best || s.last > m.best.score) m.best = { who: s.who, score: s.last };
    if (!left) { s.legs++; m.ends = 'won'; this.wins(m.turn); }
  }
  private next(): void {
    const m = this.match, other = m.sides[1 - m.turn] ? 1 - m.turn : m.turn;
    if (m.ends === 'won') { this.deal(m.sides[1 - this.first] ? 1 - this.first : m.turn); return; }
    m.turn = other; m.darts = []; m.ends = null; m.start = m.sides[other]!.left;
  }
  private drop(at: number): void {
    if (at < 0) { delete this.match.knock; return; }
    this.forfeit(at);
    const m = this.match, other = m.sides[1 - at];
    m.sides[at] = null;
    if (!other) { this.match = { ...emptyMatch(), leg: m.leg, from: m.from, serial: m.serial, best: m.best }; this.deal(0); return; }
    if (m.ends === 'won') this.deal(1 - at);
    else if (m.turn === at) { m.turn = 1 - at; m.darts = []; m.ends = null; m.start = other.left; }
  }

  keep(here: (who: number) => boolean): boolean {
    let changed = false;
    if (this.match.knock && !here(this.match.knock.who)) { delete this.match.knock; changed = true; }
    for (const [i, s] of [...this.match.sides.entries()]) if (s && this.match.sides[i] && !here(s.who)) { this.drop(i); changed = true; }
    return changed;
  }
  tick(dt: number): boolean {
    const { most } = this;
    if (most === null) { this.idle = 0; return false; }
    this.idle += dt;
    if (this.idle < most) return false;
    this.idle = 0;
    this.next();
    return true;
  }
}

const whole = (v: unknown, least: number, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= least && v <= most;
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
export const isDart = (v: unknown): v is Dart => object(v) && whole(v.x, -FAR.x * FINE, FAR.x * FINE) && whole(v.y, -FAR.y * FINE, FAR.y * FINE);
const isThrower = (v: unknown): v is Thrower => object(v) && whole(v.who, 0, 63) && whole(v.left, 0, 501) && whole(v.legs, 0, 1e6) && (v.last === null || whole(v.last, 0, 180)) && whole(v.chips, 0, 1e9) && typeof v.ready === 'boolean';
const isBet = (v: unknown): v is Bet => object(v) && whole(v.leg, 0, 1e9) && whole(v.staked, 0, 50) && (v.winner === null || whole(v.winner, NOBODY, 1));
export function isMatch(v: unknown): v is Match {
  return object(v) && isBacked(v) && (v.from === 301 || v.from === 501) && Array.isArray(v.sides) && v.sides.length === 2 && v.sides.every((s) => s === null || isThrower(s)) && whole(v.turn, 0, 1) && (v.sides[v.turn] !== null || v.sides[1 - v.turn] === null)
    && Array.isArray(v.darts) && v.darts.length <= 3 && v.darts.every(isDart) && whole(v.start, 0, 501) && (v.ends === null || v.ends === 'bust' || v.ends === 'won') && whole(v.thrown, 0, 1e9) && whole(v.serial, 0, 1e9)
    && (v.best === null || (object(v.best) && whole(v.best.who, 0, 63) && whole(v.best.score, 0, 180)))
    && (v.knock === undefined || (object(v.knock) && whole(v.knock.who, 0, 63) && typeof v.knock.no === 'boolean')) && whole(v.leg, 0, 1e9) && STAKES.includes(v.stake as 10) && (v.bet === null || (isBet(v.bet) && (v.bet.winner !== null || v.sides.every((s) => s !== null))));
}
