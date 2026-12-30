import { isBacked, isTurn, turnedTo, TURNS, turnsAt, type Backed, type Pays } from './pays';

export const FRUIT = ['moon', 'bar', 'bell', 'plum', 'orange', 'lemon', 'cherry'] as const;
export type Fruit = (typeof FRUIT)[number];
export type Stops = [number, number, number];

export const PLACES = 20, STAKES = [10, 20, 50] as const, START = 1000;
const LETTERS: Record<string, Fruit> = { m: 'moon', r: 'bar', b: 'bell', p: 'plum', o: 'orange', l: 'lemon', c: 'cherry' };
const strip = (letters: string): readonly Fruit[] => [...letters].map((l) => LETTERS[l]);
export const STRIPS = ['mpobropcopboclrcpboc', 'mobcoprocpoblobprbop', 'mcobpobrcprobpobpolp'].map(strip) as unknown as readonly [readonly Fruit[], readonly Fruit[], readonly Fruit[]];

export interface Prize { row: readonly (Fruit | null)[]; times: number }
export const PRIZES: readonly Prize[] = [
  { row: ['moon', 'moon', 'moon'], times: 100 },
  { row: ['bar', 'bar', 'bar'], times: 40 },
  { row: ['bell', 'bell', 'bell'], times: 20 },
  { row: ['plum', 'plum', 'plum'], times: 14 },
  { row: ['orange', 'orange', 'orange'], times: 10 },
  { row: ['cherry', 'cherry', null], times: 5 },
  { row: ['cherry', null, null], times: 2 },
];
export const MOST_TIMES = PRIZES[0].times;

export const shownAt = (stops: Readonly<Stops>): Fruit[] => stops.map((s, i) => STRIPS[i][s]);
export const prizeOf = (stops: Readonly<Stops>): number => { const at = shownAt(stops); return PRIZES.findIndex((p) => p.row.every((f, i) => f === null || f === at[i])); };
export const backOf = (stops: Readonly<Stops>, stake: number): number => (PRIZES[prizeOf(stops)]?.times ?? 0) * stake;

function counted(): { ways: number[]; none: number } {
  const ways = PRIZES.map(() => 0);
  let none = 0;
  for (let a = 0; a < PLACES; a++) for (let b = 0; b < PLACES; b++) for (let c = 0; c < PLACES; c++) { const p = prizeOf([a, b, c]); if (p < 0) none++; else ways[p]++; }
  return { ways, none };
}
export const ALL = PLACES ** 3;
export const WAYS: readonly number[] = counted().ways;
export const oneIn = (prize: number): number => ALL / WAYS[prize];
export const KEEPS = 1 - PRIZES.reduce((n, p, i) => n + p.times * WAYS[i], 0) / ALL;

export function anyStops(): Stops {
  const one = new Uint32Array(1), most = Math.floor(2 ** 32 / PLACES) * PLACES;
  return [0, 1, 2].map(() => { do crypto.getRandomValues(one); while (one[0] >= most); return one[0] % PLACES; }) as Stops;
}

export interface Puller { who: number; chips: number; ready: boolean; bet: number | null; back: number }
export interface Slots extends Backed { pull: number; stops: Stops; sides: (Puller | null)[] }
export const PULLS = ['join', 'pull', 'leave', ...TURNS] as const;
export type Pulls = (typeof PULLS)[number];
export const emptySlots = (pays: Pays = 'chips'): Slots => ({ pull: 0, stops: [3, 8, 14], sides: [null], pays, look: 0 });

export function mayPull(m: Slots, who: number, what: Pulls, spot: number): boolean {
  const [s] = m.sides;
  if (what === 'join') return !s;
  if (!s || s.who !== who) return false;
  if (isTurn(what)) return turnsAt(m, true, true).includes(what);
  return what === 'leave' || (m.pays === 'house' && spot in STAKES && s.chips >= STAKES[spot]);
}

export class Bandit {
  state: Slots;
  readonly rest = null;
  constructor(private draw: () => Stops = anyStops, private generous = true) { this.state = emptySlots(this.first); }
  private get first(): Pays { return this.generous ? 'chips' : 'house'; }

  save(): Slots { return structuredClone(this.state); }
  load(m: Slots): this { this.state = { ...emptySlots(this.first), ...structuredClone(m) }; return this; }
  tick(): boolean { return false; }

  ask(who: number, what: Pulls, spot = 0): boolean {
    const m = this.state;
    if (!mayPull(m, who, what, spot)) return false;
    if (what === 'join') { m.sides[0] = { who, chips: START, ready: false, bet: null, back: 0 }; return true; }
    if (what === 'leave') { Object.assign(m, { sides: [null], pays: this.first, look: 0 }); return true; }
    if (isTurn(what)) { Object.assign(m, turnedTo(m, what)); return true; }
    const s = m.sides[0]!, bet = STAKES[spot];
    m.pull++; m.stops = this.draw();
    s.bet = bet; s.back = backOf(m.stops, bet); s.chips += s.back - bet;
    if (this.generous && s.chips < STAKES[0]) s.chips = START;
    return true;
  }
  keep(here: (who: number) => boolean): boolean { const [s] = this.state.sides; return !!s && !here(s.who) && this.ask(s.who, 'leave'); }
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const isPuller = (v: unknown): v is Puller => {
  const s = v as Record<string, unknown> | null;
  return typeof s === 'object' && s !== null && whole(s.who, 63) && whole(s.chips, 1e9) && typeof s.ready === 'boolean' && (s.bet === null || (STAKES as readonly unknown[]).includes(s.bet)) && whole(s.back, MOST_TIMES * 50);
};
export function isSlots(v: unknown): v is Slots {
  const m = v as Record<string, unknown> | null;
  return typeof m === 'object' && m !== null && whole(m.pull, 1e9) && isBacked(m)
    && Array.isArray(m.stops) && m.stops.length === 3 && m.stops.every((s) => whole(s, PLACES - 1)) && Array.isArray(m.sides) && m.sides.length === 1 && (m.sides[0] === null || isPuller(m.sides[0]));
}
