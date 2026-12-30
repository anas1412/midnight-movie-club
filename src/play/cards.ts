import { seeded } from '../core/math';
import { isBacked, isTurn, turnedTo, TURNS, turnsAt, type Backed, type Pays, type Turn } from './pays';

export type Move = 'deal' | 'hit' | 'stand' | 'double' | 'more' | 'less' | Turn;
export const MOVES: readonly Move[] = ['deal', 'hit', 'stand', 'double', 'more', 'less', ...TURNS];
export const rankOf = (card: number): number => card % 13;
export const suitOf = (card: number): number => Math.floor(card / 13);

export interface Side { cards: number[]; done: boolean; chips: number; bet: number; won: number | null; stake: number; ready: boolean }
export interface Table extends Backed {
  hand: number;
  sides: (Side | null)[];
  house: number[];
  hidden: boolean;
  turn: number;
}

export const CHAIRS = 4, PURSE = 100, STAKES = [10, 20, 50] as const;
export const THINKING = 30, WAITING = 15;
const nobody = (): Table['sides'] => Array.from({ length: CHAIRS }, () => null);
export const emptyTable = (pays: Pays = 'chips'): Table => ({ hand: 0, sides: nobody(), house: [], hidden: false, turn: -1, pays, look: 0 });
export const newSide = (): Side => ({ cards: [], done: true, chips: PURSE, bet: 0, won: null, stake: STAKES[0], ready: false });

const seated = (t: Table): Side[] => t.sides.filter((s): s is Side => s !== null);
export function patience(t: Table): number {
  const all = seated(t);
  return all.length < 2 ? 0 : t.turn >= 0 ? THINKING : all.some((s) => s.ready) ? WAITING : 0;
}
export const moment = (t: Table): string => `${t.hand}:${t.turn}:${t.turn < 0 ? '' : t.sides[t.turn]?.cards.length}:${patience(t)}`;

export function total(cards: readonly number[]): { points: number; soft: boolean } {
  let points = 0, aces = 0;
  for (const c of cards) { const r = rankOf(c); points += Math.min(10, r + 1); if (r === 0) aces++; }
  const soft = aces > 0 && points + 10 <= 21;
  return { points: soft ? points + 10 : points, soft };
}
export const isTwentyOne = (cards: readonly number[]): boolean => cards.length === 2 && total(cards).points === 21;

export function pack(seed: number): number[] {
  const r = seeded(seed), cards = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}

export interface Dealt { table: Table; cards: number[]; since: number; at: string }
export const lastsFor = (t: Table, by: number): boolean => t.turn < 0 && !t.sides[by]?.ready && t.sides.every((s, i) => (s !== null) === (i === by));

export class Dealer {
  table: Table;
  private cards: number[] = [];
  private since = 0;
  private at = '';

  constructor(private seed: () => number = () => Math.floor(Math.random() * 2 ** 31), private shuffle: () => number[] = () => pack(this.seed()), private generous = true) { this.table = emptyTable(this.first); }
  private get first(): Pays { return this.generous ? 'chips' : 'house'; }

  save(): Dealt { return structuredClone({ table: this.table, cards: this.cards, since: this.since, at: this.at }); }
  load(d: Dealt): this { const { table, cards, since, at } = structuredClone(d); this.table = { ...emptyTable(this.first), ...table }; this.cards = cards; this.since = since; this.at = at; return this; }
  get rest(): number | null { const most = patience(this.table); return most ? most - (this.at === moment(this.table) ? this.since : 0) : null; }

  adopt(t: Table): void {
    this.table = structuredClone(t);
    const out = new Set([...t.house, ...t.sides.flatMap((s) => s?.cards ?? [])]);
    this.cards = this.shuffle().filter((c) => !out.has(c));
    this.since = 0;
  }

  seat(taken: readonly boolean[]): boolean {
    let changed = false;
    for (let i = 0; i < CHAIRS; i++) {
      const s = this.table.sides[i];
      if (taken[i] && !s) { this.table.sides[i] = newSide(); changed = true; }
      else if (!taken[i] && s) { this.table.sides[i] = null; changed = true; if (this.table.turn === i) this.pass(); }
    }
    if (changed && !seated(this.table).length) this.table = { ...emptyTable(this.first), hand: this.table.hand + 1 };
    else if (changed) this.begin(false);
    return changed;
  }

  tick(dt: number): boolean {
    const t = this.table, now = moment(t), most = patience(t);
    if (now !== this.at) { this.at = now; this.since = 0; }
    this.since += dt;
    if (!most || this.since < most) return false;
    this.since = 0;
    if (t.turn >= 0) { t.sides[t.turn]!.done = true; this.pass(); } else this.begin(true);
    return true;
  }

  may(by: number): Move[] { return mayAt(this.table, by); }

  move(by: number, what: Move): boolean {
    if (!this.may(by).includes(what)) return false;
    const s = this.table.sides[by]!, t = this.table;
    if (what === 'stir') { t.look++; return true; }
    if (isTurn(what)) { this.table = { ...emptyTable(), hand: t.hand + 1, ...turnedTo(t, what), sides: t.sides.map((o) => o && newSide()) }; return true; }
    if (what === 'more' || what === 'less') { s.stake = STAKES[STAKES.indexOf(s.stake as 10) + (what === 'more' ? 1 : -1)]; return true; }
    if (what === 'deal') { s.ready = true; this.begin(false); return true; }
    if (what === 'stand') { s.done = true; this.pass(); return true; }
    if (what === 'double') { s.chips -= s.bet; s.bet *= 2; }
    s.cards.push(this.cards.pop()!);
    if (what === 'double' || total(s.cards).points >= 21) { s.done = true; this.pass(); }
    return true;
  }

  private begin(late: boolean): void {
    const t = this.table, all = seated(t), playing = all.filter((s) => s.ready);
    if (t.pays !== 'house' || t.turn >= 0 || !playing.length || (!late && playing.length < all.length)) return;
    this.cards = this.shuffle();
    t.hand++; t.hidden = true; t.house = [];
    for (const s of all) {
      s.won = null; s.cards = []; s.done = true; s.bet = 0;
      if (!s.ready) continue;
      s.ready = false; s.bet = s.stake; s.chips -= s.stake;
    }
    for (let round = 0; round < 2; round++) { for (const s of playing) s.cards.push(this.cards.pop()!); t.house.push(this.cards.pop()!); }
    for (const s of playing) s.done = isTwentyOne(s.cards);
    this.pass();
  }

  private pass(): void {
    const t = this.table;
    if (!t.house.length) { t.turn = -1; return; }
    t.turn = t.sides.findIndex((s) => s && !s.done && s.cards.length > 0);
    if (t.turn >= 0) return;
    const playing = seated(t).filter((s) => s.cards.length > 0 && s.won === null);
    if (!t.hidden) return;
    t.hidden = false;
    if (playing.some((s) => total(s.cards).points <= 21 && !isTwentyOne(s.cards))) while (total(t.house).points < 17) t.house.push(this.cards.pop()!);
    const house = total(t.house).points;
    for (const s of playing) {
      const mine = total(s.cards).points, back = mine > 21 ? 0
        : isTwentyOne(s.cards) ? (isTwentyOne(t.house) ? s.bet : s.bet * 2.5)
          : isTwentyOne(t.house) ? 0 : house > 21 || mine > house ? s.bet * 2 : mine === house ? s.bet : 0;
      s.chips += back; s.won = back - s.bet;
      if (this.generous && s.chips < STAKES[0]) s.chips = PURSE;
      while (s.stake > s.chips && s.stake > STAKES[0]) s.stake = STAKES[STAKES.indexOf(s.stake as 10) - 1];
    }
  }
}

export function mayAt(t: Table, by: number): Move[] {
  const s = t.sides[by];
  if (!s) return [];
  const turns = turnsAt(t, t.turn < 0 && !t.sides.some((o) => o?.ready), lastsFor(t, by));
  if (t.pays !== 'house') return turns;
  if (t.turn === -1) {
    if (s.ready) return [];
    const at = STAKES.indexOf(s.stake as 10);
    return [...turns, ...(s.stake <= s.chips ? ['deal' as const] : []), ...(at < STAKES.length - 1 && STAKES[at + 1] <= s.chips ? ['more' as const] : []), ...(at > 0 ? ['less' as const] : [])];
  }
  if (t.turn !== by || s.done) return [];
  return ['hit', 'stand', ...(s.cards.length === 2 && s.chips >= s.bet ? ['double' as const] : [])];
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const isHand = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 12 && v.every((c) => whole(c, 51));
const isSide = (v: unknown): v is Side => {
  const s = v as Record<string, unknown> | null;
  return typeof s === 'object' && s !== null && isHand(s.cards) && typeof s.done === 'boolean' && typeof s.ready === 'boolean' && whole(s.chips, 1e9) && whole(s.bet, 1e6)
    && STAKES.includes(s.stake as 10) && (s.won === null || (Number.isInteger(s.won) && Math.abs(s.won as number) < 1e6));
};
export function isTable(v: unknown): v is Table {
  const t = v as Record<string, unknown> | null;
  return typeof t === 'object' && t !== null && whole(t.hand, 1e9) && isBacked(t) && isHand(t.house) && typeof t.hidden === 'boolean' && (t.turn === -1 || whole(t.turn, CHAIRS - 1))
    && Array.isArray(t.sides) && t.sides.length === CHAIRS && t.sides.every((s) => s === null || isSide(s)) && (t.turn === -1 || t.sides[t.turn as number] !== null);
}
