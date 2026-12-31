import { MOST_FROM_ONE, MOST_LOST } from '../../server/limits.js';
import type { Action } from '../core/bindings';
import type { Saying } from '../world/props/signs';

export type GameName = 'blackjack' | 'roulette' | 'darts' | 'chess' | 'slots';
export interface Play { game: GameName; what: string; at: number; spot: number; nth?: number }
export interface Seen { v: number; rest: number | null; mine: number; grown: boolean; may: number; pair?: boolean; state: unknown }
export interface Bank { readonly signedIn: boolean; plays(play: Play): Promise<{ coins: number; table: Seen } | null>; counts(coins: number): void; lays(coins: number): void }
export type Trouble = 'away' | 'sign' | 'age' | 'short' | 'enough' | 'pair';

export const isSeen = (v: unknown): v is Seen => {
  const s = v as Seen | null, whole = (n: unknown): boolean => Number.isInteger(n);
  return typeof s === 'object' && s !== null && whole(s.v) && (s.rest === null || (whole(s.rest) && s.rest >= 0)) && whole(s.mine) && typeof s.grown === 'boolean' && whole(s.may) && (s.pair === undefined || typeof s.pair === 'boolean') && s.state !== undefined;
};
const BEAT = 20, SOON = 0.35, AGAIN = 4, LEAST = 1, PATIENT = 5;

export interface Serving<T> {
  game: GameName;
  nth?: number;
  atOnce?: boolean;
  bank: Bank;
  is(v: unknown): v is T;
  show(): void;
  again(): void;
}

export class CoinTable<T> {
  state: T | null = null;
  mine = -1;
  held: number | null = null;
  private look = 0;
  private counted = true;
  private laid = 0;
  private v = 0;
  private may = 0;
  private paired = false;
  private grown: boolean | null = null;
  private fails = 0;
  private stale = true;
  private busy = false;
  private due: number | null = null;
  private waiting = false;
  private beat = 0;
  private hold = 0;
  private asked = 0;
  private wants = '';

  constructor(private s: Serving<T>) {}

  lays(coins: number): void { this.laid += coins; this.s.bank.lays(coins); }
  tells(): void { if (!this.counted && this.held !== null && this.s.bank.signedIn) { this.counted = true; this.s.bank.counts(this.held); } }
  get waits(): boolean { return this.busy && this.wants !== 'look'; }
  get left(): number | null { return this.due === null ? null : Math.max(0, (this.due - Date.now()) / 1000); }
  get away(): boolean { return this.fails > 0; }

  hint(look: number): void { if (look !== this.look) { this.look = look; this.stale = true; } }
  leave(): void {
    if (this.mine >= 0) void this.ask('leave', this.mine);
    this.mine = -1;
  }

  async ask(what: string, at: number, spot = 0): Promise<void> {
    if (what === 'look' && this.busy) return;
    const turn = ++this.asked;
    this.busy = true; this.stale = false; this.beat = 0; this.wants = what;
    const answer = await this.s.bank.plays({ game: this.s.game, what, at: Math.max(0, at), spot, ...(this.s.nth && { nth: this.s.nth }) });
    if (turn !== this.asked && !answer) return;
    if (turn === this.asked) this.busy = false;
    const seen = answer?.table, state: unknown = isSeen(seen) ? { ...(seen.state as object), look: 0 } : null;
    if (!answer || !isSeen(seen) || !this.s.is(state)) { this.hold = AGAIN * Math.min(++this.fails, PATIENT); this.stale = true; this.s.show(); return; }
    this.fails = 0;
    if (seen.v < this.v) return;
    const news = seen.v !== this.v;
    this.v = seen.v; this.mine = seen.mine; this.may = seen.may; this.paired = seen.pair ?? false; this.held = answer.coins; this.counted = !!this.s.atOnce && what === 'look' && seen.mine < 0; this.due = seen.rest === null ? null : Date.now() + seen.rest; this.waiting = seen.rest !== null;
    if (this.s.bank.signedIn) this.grown = seen.grown;
    this.state = state;
    this.s.show();
    if (news && what !== 'look') this.s.again();
  }

  trouble(at: number): Trouble | null {
    if (at < 0) return null;
    if (!this.s.bank.signedIn) return 'sign';
    if (this.away) return 'away';
    if (this.grown === false) return 'age';
    if (this.may >= LEAST || this.mine < 0 || this.held === null) return null;
    return this.paired ? 'pair' : this.held < LEAST ? 'short' : 'enough';
  }

  update(dt: number, near: boolean, at: number, hiding: boolean): void {
    this.beat += dt;
    this.hold = Math.max(0, this.hold - dt);
    if (!hiding && !this.waits) { if (this.laid && this.counted) this.s.bank.lays(-this.laid); this.laid = 0; this.tells(); }
    if (this.busy || this.hold > 0) return;
    const wants = at >= 0 && this.mine < 0 && this.s.bank.signedIn && this.grown !== false;
    if (wants && (this.wants !== 'join' || this.beat > AGAIN)) void this.ask('join', at);
    else if ((near || this.mine >= 0) && (this.stale || (this.waiting && Date.now() >= this.due! + SOON * 1000) || (this.mine >= 0 && this.beat >= BEAT))) { this.waiting = false; void this.ask('look', at); }
  }
}

export function tellTrouble(why: Trouble, key: (a: Action) => string): Saying {
  if (why === 'age') return { must: true, head: 'Are you 18 or older?', lines: ['Coins are for adults only', `${key('interact')} says yes, I am.`, 'You are asked only once.'] };
  if (why === 'sign') return { must: true, head: 'Sign in to play', lines: ['You are no longer signed in', 'Leave the house and sign in', 'at the front door.'] };
  if (why === 'short') return { must: true, head: 'The purse is empty', lines: ['The smallest bet is one coin', 'The house pays 1 to 3 a minute', 'while the door is open to everyone.'] };
  if (why === 'enough') return { must: true, head: 'Enough for today', lines: [`You have lost ${MOST_LOST} coins`, 'The house takes no more in one day.', 'Come back tomorrow.'] };
  if (why === 'pair') return { must: true, head: 'Enough between you two', lines: [`${MOST_FROM_ONE} coins have changed hands`, 'More than that in one day', 'the house does not allow.'] };
  return { must: true, head: 'One moment', lines: ['The cashier is not answering', 'Your coins are safe.', 'The house tries again by itself.'] };
}
export const counting: Saying = { head: 'One moment', lines: ['The cashier counts your coins'] };
