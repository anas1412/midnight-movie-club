import { CLOTH, isRed, ORDER } from './cloth';
import { isBacked, STAKES, type Backed } from './pays';

export interface Spot { covers: readonly number[]; x: number; z: number; kind: 'number' | 'split' | 'street' | 'corner' | 'line' | 'trio' | 'four' | 'column' | 'dozen' | 'half'; says: string }
const { zero, zeroWide, column, row, rows, outside } = CLOTH;
const at = (c: number): number => zero - column * c, up = (r: number): number => rows + row * r;
const listed = (n: readonly number[]): string => `${n.slice(0, -1).join(', ')} or ${n[n.length - 1]}`;
const from = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function laidOut(): Spot[] {
  const out: Spot[] = [], put = (kind: Spot['kind'], x: number, z: number, covers: readonly number[], says = listed(covers)): void => { out.push({ kind, x, z, covers, says }); };
  const n = (c: number, r: number): number => c * 3 + r + 1;
  put('number', zero + zeroWide / 2, up(1.5), [0], 'Zero');
  for (let c = 0; c < 12; c++) for (let r = 0; r < 3; r++) put('number', at(c + 0.5), up(r + 0.5), [n(c, r)], `${n(c, r)}, ${isRed(n(c, r)) ? 'red' : 'black'}`);
  for (let c = 0; c < 12; c++) for (let r = 0; r < 2; r++) put('split', at(c + 0.5), up(r + 1), [n(c, r), n(c, r + 1)]);
  for (let c = 0; c < 11; c++) for (let r = 0; r < 3; r++) put('split', at(c + 1), up(r + 0.5), [n(c, r), n(c + 1, r)]);
  for (let r = 0; r < 3; r++) put('split', zero, up(r + 0.5), [0, r + 1]);
  for (let c = 0; c < 12; c++) put('street', at(c + 0.5), rows, from(n(c, 0), n(c, 2)));
  for (let c = 0; c < 11; c++) for (let r = 0; r < 2; r++) put('corner', at(c + 1), up(r + 1), [n(c, r), n(c, r + 1), n(c + 1, r), n(c + 1, r + 1)]);
  for (let c = 0; c < 11; c++) put('line', at(c + 1), rows, from(n(c, 0), n(c + 1, 2)), `${n(c, 0)} to ${n(c + 1, 2)}`);
  for (let r = 1; r < 3; r++) put('trio', zero, up(r), [0, r, r + 1]);
  put('four', zero, rows, [0, 1, 2, 3]);
  for (let r = 0; r < 3; r++) put('column', at(12.5), up(r + 0.5), Array.from({ length: 12 }, (_, c) => n(c, r)), `The row from ${r + 1} to ${r + 34}`);
  for (let d = 0; d < 3; d++) put('dozen', at(d * 4 + 2), rows - outside / 2, from(d * 12 + 1, d * 12 + 12), `${d * 12 + 1} to ${d * 12 + 12}`);
  const all = from(1, 36);
  ([['1 to 18', from(1, 18)], ['Even', all.filter((v) => v % 2 === 0)], ['Red', all.filter(isRed)], ['Black', all.filter((v) => !isRed(v))], ['Odd', all.filter((v) => v % 2 === 1)], ['19 to 36', from(19, 36)]] as const)
    .forEach(([says, covers], i) => put('half', at(i * 2 + 1), rows - outside * 1.5, covers, says));
  return out;
}
export const SPOTS: readonly Spot[] = laidOut();
export const paysOn = (s: Spot): number => 36 / s.covers.length - 1;

export function nearestSpot(x: number, z: number, reach = 0.07): number {
  let best = -1, least = Infinity;
  SPOTS.forEach((s, i) => {
    const wide = s.kind === 'dozen' ? column * 2 : s.kind === 'half' ? column : 0, d = Math.hypot(Math.max(0, Math.abs(s.x - x) - wide * 0.95), s.z - z);
    if (d < least) { least = d; best = i; }
  });
  return least < reach ? best : -1;
}
export function stepSpot(i: number, dx: number, dz: number): number {
  const s = SPOTS[i];
  let best = i, least = Infinity;
  SPOTS.forEach((o, k) => {
    const on = (o.x - s.x) * dx + (o.z - s.z) * dz, off = Math.abs((o.x - s.x) * dz) + Math.abs((o.z - s.z) * dx);
    if (on > 1e-6 && on + off * 2.5 < least - 1e-9) { least = on + off * 2.5; best = k; }
  });
  return best;
}

export const MOST = 200, PLAYERS = 6, BETTING = 25, ROLL = 14.5;
export const ASKS = ['join', 'put', 'take', 'ready', 'again', 'leave', 'stir'] as const;
export type Asked = (typeof ASKS)[number];
export type Stake = [spot: number, worth: number];
export interface Punter { who: number; chips: number; bets: Stake[]; before: Stake[]; ready: boolean; won: number | null }
export interface Wheel extends Backed { spin: number; number: number | null; rolling: boolean; last: number[]; sides: (Punter | null)[] }
export const emptyWheel = (): Wheel => ({ spin: 0, number: null, rolling: false, last: [], sides: Array.from({ length: PLAYERS }, () => null), look: 0 });
export const staked = (bets: readonly Stake[]): number => bets.reduce((n, [, w]) => n + w, 0);
export const backOn = (bets: readonly Stake[], number: number): number => bets.reduce((n, [s, w]) => n + (SPOTS[s].covers.includes(number) ? w * (paysOn(SPOTS[s]) + 1) : 0), 0);
export const sideOf = (w: Wheel, who: number): number => w.sides.findIndex((s) => s?.who === who);
const present = (w: Wheel): Punter[] => w.sides.filter((s): s is Punter => s !== null);
export const sand = (w: Wheel): number => (!w.rolling && present(w).length ? BETTING : 0);

export const onSpot = (s: Punter, spot: number): number => staked(s.bets.filter(([b]) => b === spot));
export const TOP = STAKES[STAKES.length - 1];
export const raised = (s: Punter, spot: number): number => { const on = onSpot(s, spot); return Math.min(STAKES.find((n) => n > on) ?? on, on + s.chips, on + MOST - staked(s.bets)); };
export const lowered = (s: Punter, spot: number): number => STAKES.filter((n) => n < onSpot(s, spot)).at(-1) ?? 0;
export type Limit = 'spot' | 'spin' | 'day' | 'purse';
export const limitOf = (s: Punter, spot: number, held: number | null): Limit | null => (s.chips <= 0 ? (held !== null && held > staked(s.bets) ? 'day' : 'purse') : staked(s.bets) >= MOST ? 'spin' : onSpot(s, spot) >= TOP ? 'spot' : null);

export function mayAsk(w: Wheel, who: number, what: Asked, spot: number): boolean {
  const s = w.sides[sideOf(w, who)];
  if (what === 'join') return !s && w.sides.includes(null);
  if (!s) return false;
  if (what === 'leave' || what === 'stir') return true;
  if (w.rolling || s.ready) return false;
  const on = staked(s.bets);
  if (what === 'put') return !!SPOTS[spot] && raised(s, spot) > onSpot(s, spot);
  if (what === 'take') return s.bets.some(([b]) => b === spot);
  if (what === 'again') return !on && s.before.length > 0 && s.before.every(([, n]) => n <= TOP) && staked(s.before) <= s.chips;
  return on > 0;
}

export function anyNumber(): number {
  const one = new Uint32Array(1), most = Math.floor(2 ** 32 / 37) * 37;
  do crypto.getRandomValues(one); while (one[0] >= most);
  return one[0] % 37;
}

export interface Spun { wheel: Wheel; since: number; running: boolean }

export class Croupier {
  wheel: Wheel;
  private since = 0;
  private running = false;

  constructor(private draw: () => number = anyNumber) { this.wheel = emptyWheel(); }

  save(): Spun { return structuredClone({ wheel: this.wheel, since: this.since, running: this.running }); }
  load(s: Spun): this { const { wheel, since, running } = structuredClone(s); this.wheel = { ...emptyWheel(), ...wheel }; this.since = since; this.running = running; return this; }
  get rest(): number | null { const w = this.wheel, most = w.rolling ? ROLL : sand(w); return most ? most - (this.running ? this.since : 0) : null; }

  adopt(w: Wheel): void { this.wheel = structuredClone(w); this.since = 0; this.running = w.rolling || sand(w) > 0; }

  ask(who: number, what: Asked, spot = 0): boolean {
    const w = this.wheel;
    if (!mayAsk(w, who, what, spot)) return false;
    if (what === 'join') { w.sides[w.sides.indexOf(null)] = { who, chips: 0, bets: [], before: [], ready: false, won: null }; return true; }
    const i = sideOf(w, who), s = w.sides[i]!;
    if (what === 'leave') { w.sides[i] = null; this.begin(); return true; }
    if (what === 'stir') { w.look++; return true; }
    if (what === 'put' || what === 'take') {
      const to = what === 'put' ? raised(s, spot) : lowered(s, spot), on = s.bets.find(([b]) => b === spot);
      s.chips -= to - onSpot(s, spot);
      if (on) on[1] = to; else s.bets.push([spot, to]);
      s.bets = s.bets.filter(([, n]) => n > 0);
      if (what === 'put') s.won = null;
    }
    else if (what === 'again') { s.bets = structuredClone(s.before); s.chips -= staked(s.bets); s.won = null; }
    else { s.ready = true; this.begin(); }
    return true;
  }

  keep(here: (who: number) => boolean): boolean {
    let changed = false;
    this.wheel.sides.forEach((s, i) => { if (s && !here(s.who)) { this.wheel.sides[i] = null; changed = true; } });
    if (changed) this.begin();
    return changed;
  }

  private begin(late = false): void {
    const w = this.wheel, all = present(w);
    if (w.rolling || !all.length || (!late && (all.some((s) => !s.ready) || !all.some((s) => s.bets.length)))) return;
    w.spin++; w.number = this.draw(); w.rolling = true; this.since = 0;
    for (const s of all) { s.ready = false; s.won = null; }
  }

  tick(dt: number): boolean {
    const w = this.wheel, waits = w.rolling || sand(w) > 0;
    if (waits !== this.running) { this.running = waits; this.since = 0; }
    if (!waits) return false;
    this.since += dt;
    if (this.since < (w.rolling ? ROLL : BETTING)) return false;
    if (!w.rolling) { this.begin(true); return true; }
    w.rolling = false; this.since = 0;
    w.last = [w.number!, ...w.last].slice(0, 10);
    for (const s of present(w)) {
      if (!s.bets.length) continue;
      const back = backOn(s.bets, w.number!);
      s.won = back - staked(s.bets); s.chips += back; s.before = s.bets; s.bets = [];
    }
    return true;
  }
}

export const pocketOf = (n: number): number => (ORDER as readonly number[]).indexOf(n);
const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const isBets = (v: unknown): v is Stake[] => Array.isArray(v) && v.length <= SPOTS.length && v.every((b) => Array.isArray(b) && b.length === 2 && whole(b[0], SPOTS.length - 1) && whole(b[1], MOST));
const isPunter = (v: unknown): v is Punter => {
  const s = v as Record<string, unknown> | null;
  return typeof s === 'object' && s !== null && whole(s.who, 63) && whole(s.chips, 1e9) && isBets(s.bets) && isBets(s.before) && typeof s.ready === 'boolean' && (s.won === null || (Number.isInteger(s.won) && Math.abs(s.won as number) < 1e6));
};
export function isWheel(v: unknown): v is Wheel {
  const w = v as Record<string, unknown> | null;
  return typeof w === 'object' && w !== null && whole(w.spin, 1e9) && isBacked(w) && (w.number === null || whole(w.number, 36)) && typeof w.rolling === 'boolean' && !(w.rolling && w.number === null)
    && Array.isArray(w.last) && w.last.length <= 10 && w.last.every((n) => whole(n, 36)) && Array.isArray(w.sides) && w.sides.length === PLAYERS && w.sides.every((s) => s === null || isPunter(s));
}
