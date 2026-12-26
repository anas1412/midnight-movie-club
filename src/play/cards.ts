import { seeded } from '../core/math';

/**
 * Twenty-one, at the card table: one or two players against the house. Everything about a game follows from the
 * seed its pack was shuffled with and the moves made since, so the host keeps it and every browser shows the same.
 * A card is a number from 0 to 51: suits in fours of thirteen (spades, hearts, diamonds, clubs), the ace first.
 */
export type Move = 'deal' | 'hit' | 'stand' | 'double';
export const MOVES: readonly Move[] = ['deal', 'hit', 'stand', 'double'];
export const rankOf = (card: number): number => card % 13;
export const suitOf = (card: number): number => Math.floor(card / 13);

/** What each side of the table has: its cards, whether it has finished, its chips, and what it has staked. */
export interface Side { cards: number[]; done: boolean; chips: number; bet: number; /** How the last hand ended: chips won, 0 for a draw. Null while it is played. */ won: number | null }
export interface Table {
  /** Goes up with every hand: whoever sees another number clears the table. */
  hand: number;
  /** The two chairs. Null for one nobody plays from. */
  sides: [Side | null, Side | null];
  house: number[];
  /** Whether the house's second card is still face down. */
  hidden: boolean;
  /** Whose turn it is, or -1 between hands. */
  turn: -1 | 0 | 1;
}

export const PURSE = 100, STAKE = 10;
export const emptyTable = (): Table => ({ hand: 0, sides: [null, null], house: [], hidden: false, turn: -1 });

/** What a hand counts for: tens for the court, eleven for an ace while that does not break it. */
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

/** The game as the host keeps it: the table everyone sees, and the pack nobody does. */
export class Dealer {
  table = emptyTable();
  private cards: number[] = [];

  constructor(private seed: () => number = () => Math.floor(Math.random() * 2 ** 31)) {}

  /** Takes over a game another host was keeping: the pack is whatever is not on the table, shuffled again. */
  adopt(t: Table): void {
    this.table = structuredClone(t);
    const out = new Set([...t.house, ...t.sides.flatMap((s) => s?.cards ?? [])]);
    this.cards = pack(this.seed()).filter((c) => !out.has(c));
  }

  /** Who is in the chairs now. Whoever gets up in the middle of a hand leaves it. Says whether anything changed. */
  seat(taken: readonly [boolean, boolean]): boolean {
    let changed = false;
    for (const i of [0, 1] as const) {
      const s = this.table.sides[i];
      if (taken[i] && !s) { this.table.sides[i] = { cards: [], done: true, chips: PURSE, bet: 0, won: null }; changed = true; }
      else if (!taken[i] && s) { this.table.sides[i] = null; changed = true; if (this.table.turn === i) this.pass(); }
    }
    if (changed && this.table.sides.every((s) => !s)) this.table = { ...emptyTable(), hand: this.table.hand + 1 };
    return changed;
  }

  /** What `by` may do now. */
  may(by: 0 | 1): Move[] { return mayAt(this.table, by); }

  /** Does it, if they may. Says whether they could. */
  move(by: 0 | 1, what: Move): boolean {
    if (!this.may(by).includes(what)) return false;
    const t = this.table, s = t.sides[by]!;
    if (what === 'deal') { this.deal(); return true; }
    if (what === 'stand') { s.done = true; this.pass(); return true; }
    if (what === 'double') { s.chips -= s.bet; s.bet *= 2; }
    s.cards.push(this.cards.pop()!);
    if (what === 'double' || total(s.cards).points >= 21) { s.done = true; this.pass(); }
    return true;
  }

  private deal(): void {
    const t = this.table;
    this.cards = pack(this.seed());
    t.hand++; t.hidden = true; t.house = [this.cards.pop()!, this.cards.pop()!];
    for (const s of t.sides) if (s) {
      // Nobody is sent home: an empty purse is filled again.
      if (s.chips < STAKE) s.chips = PURSE;
      s.chips -= STAKE; s.bet = STAKE; s.won = null;
      s.cards = [this.cards.pop()!, this.cards.pop()!];
      s.done = isTwentyOne(s.cards);
    }
    t.turn = -1;
    this.pass();
  }

  /** On to the next who has not finished; after the last, the house plays and pays. */
  private pass(): void {
    const t = this.table;
    if (!t.house.length) { t.turn = -1; return; }
    const next = t.sides.findIndex((s) => s && !s.done && s.cards.length > 0);
    t.turn = next as Table['turn'];
    if (next >= 0) return;
    const playing = t.sides.filter((s): s is Side => !!s && s.cards.length > 0 && s.won === null);
    if (!t.hidden || !playing.length) return;
    t.hidden = false;
    // The house draws to sixteen and stands on seventeen, unless everyone has already gone over.
    if (playing.some((s) => total(s.cards).points <= 21 && !isTwentyOne(s.cards))) while (total(t.house).points < 17) t.house.push(this.cards.pop()!);
    const house = total(t.house).points;
    for (const s of playing) {
      const mine = total(s.cards).points, back = mine > 21 ? 0
        : isTwentyOne(s.cards) ? (isTwentyOne(t.house) ? s.bet : s.bet * 2.5)
          : isTwentyOne(t.house) ? 0 : house > 21 || mine > house ? s.bet * 2 : mine === house ? s.bet : 0;
      s.chips += back; s.won = back - s.bet;
    }
  }
}

export function mayAt(t: Table, by: 0 | 1): Move[] {
  const s = t.sides[by];
  if (!s) return [];
  if (t.turn === -1) return ['deal'];
  if (t.turn !== by || s.done) return [];
  return ['hit', 'stand', ...(s.cards.length === 2 && s.chips >= s.bet ? ['double' as const] : [])];
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const isHand = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 12 && v.every((c) => whole(c, 51));
/** Checks a table received from another browser. */
export function isTable(v: unknown): v is Table {
  const t = v as Record<string, unknown> | null;
  return typeof t === 'object' && t !== null && whole(t.hand, 1e9) && isHand(t.house) && typeof t.hidden === 'boolean' && (t.turn === -1 || t.turn === 0 || t.turn === 1)
    && Array.isArray(t.sides) && t.sides.length === 2 && t.sides.every((s) => s === null || (typeof s === 'object' && isHand(s.cards) && typeof s.done === 'boolean' && whole(s.chips, 1e9) && whole(s.bet, 1e6) && (s.won === null || (Number.isInteger(s.won) && Math.abs(s.won) < 1e6))));
}
