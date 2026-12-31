import { MOST_FROM_ONE } from '../../server/limits.js';
import type { Action } from '../core/bindings';
import type { Saying } from '../world/props/signs';

export type GameName = 'blackjack' | 'roulette' | 'darts' | 'chess' | 'slots';
export interface Play { game: GameName; what: string; at: number; spot: number; nth?: number }
export interface Seen { v: number; rest: number | null; mine: number; grown: boolean; may: number; pair?: boolean; state: unknown }
export interface Bank { readonly signedIn: boolean; readonly room?: string; plays(play: Play): Promise<{ coins: number; table: Seen } | null>; counts(coins: number): void; lays(coins: number): void }
export type Trouble = 'away' | 'sign' | 'age' | 'short' | 'pair';

export const isSeen = (v: unknown): v is Seen => {
  const s = v as Seen | null, whole = (n: unknown): boolean => Number.isInteger(n);
  return typeof s === 'object' && s !== null && whole(s.v) && (s.rest === null || (whole(s.rest) && s.rest >= 0)) && whole(s.mine) && typeof s.grown === 'boolean' && whole(s.may) && (s.pair === undefined || typeof s.pair === 'boolean') && s.state !== undefined;
};
const BEAT = 20, SOON = 0.35, AGAIN = 4, LEAST = 1, PATIENT = 5, BELIEVED = 3000;

export interface Serving<T> {
  game: GameName;
  nth?: number;
  atOnce?: boolean;
  chairs?: boolean;
  bank: Bank;
  is(v: unknown): v is T;
  show(): void;
  again(seen: Seen): void;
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
  private said = { v: 0, until: 0 };
  private room: string | undefined;
  private sat = -1;
  private was = -1;
  private owes = false;
  private turned = false;

  constructor(private s: Serving<T>) {}

  lays(coins: number): void { this.laid += coins; this.s.bank.lays(coins); }
  tells(): void { if (!this.counted && this.held !== null && this.s.bank.signedIn) { this.counted = true; this.s.bank.counts(this.held); } }
  get waits(): boolean { return this.busy && this.wants !== 'look'; }
  get left(): number | null { return this.due === null ? null : Math.max(0, (this.due - Date.now()) / 1000); }
  get away(): boolean { return this.fails > 0; }

  private strange(at: number): boolean { return !!this.s.chairs && this.mine >= 0 && this.mine !== at && this.mine !== this.was; }
  waitsFor(at: number): Saying { return this.strange(at) ? twice : this.turned ? taken : counting; }

  hint(look: number): void { if (look !== this.look) { this.look = look; this.stale = true; } }
  hears(v: number, rest: number | null, state: T): void {
    this.stale = true;
    if (!this.state || this.room !== this.s.bank.room || v <= Math.max(this.v, this.said.v)) return;
    this.said = { v, until: Date.now() + BELIEVED };
    this.rests(rest);
    this.state = state;
    this.s.show();
  }
  private rests(rest: number | null): void { this.due = rest === null ? null : Date.now() + rest; this.waiting = rest !== null; }
  leave(): void {
    if ((this.mine >= 0 && !this.strange(this.sat)) || (this.busy && (this.wants === 'join' || this.wants === 'grown'))) {
      this.was = this.mine >= 0 ? this.mine : this.sat; this.owes = true;
      void this.ask('leave', this.was);
    }
    this.mine = -1; this.turned = false;
  }

  async ask(what: string, at: number, spot = 0): Promise<void> {
    if (what === 'look' && this.busy) return;
    const turn = ++this.asked, { room } = this.s.bank;
    if (what === 'join' || what === 'grown') this.sat = at;
    this.busy = true; this.stale = false; this.beat = 0; this.wants = what;
    const answer = await this.s.bank.plays({ game: this.s.game, what, at: Math.max(0, at), spot, ...(this.s.nth && { nth: this.s.nth }) });
    if (turn !== this.asked && !answer) return;
    if (turn === this.asked) this.busy = false;
    if (room !== this.s.bank.room) { this.stale = true; return; }
    const seen = answer?.table, state: unknown = isSeen(seen) ? { ...(seen.state as object), look: 0 } : null;
    if (!answer || !isSeen(seen) || !this.s.is(state)) { this.hold = AGAIN * Math.min(++this.fails, PATIENT); this.stale = true; this.s.show(); return; }
    this.fails = 0;
    if (what === 'leave') this.owes = false;
    if (room !== this.room) { this.room = room; this.v = 0; this.was = -1; this.said = { v: 0, until: 0 }; }
    if (seen.v < this.v) return;
    const news = seen.v !== this.v;
    this.turned = (what === 'join' || (what === 'look' && this.turned)) && seen.grown && seen.mine < 0;
    this.v = seen.v; this.mine = seen.mine; this.may = seen.may; this.paired = seen.pair ?? false; this.held = answer.coins; this.counted = !!this.s.atOnce && what === 'look' && seen.mine < 0;
    if (this.s.bank.signedIn) this.grown = seen.grown;
    if (seen.v < this.said.v && Date.now() < this.said.until) this.stale = true;
    else { this.said = { v: 0, until: 0 }; this.rests(seen.rest); this.state = state; }
    this.s.show();
    if (news && what !== 'look') this.s.again(seen);
  }

  trouble(at: number): Trouble | null {
    if (at < 0) return null;
    if (!this.s.bank.signedIn) return 'sign';
    if (this.away) return 'away';
    if (this.grown === false) return 'age';
    if (this.may >= LEAST || this.mine < 0 || this.held === null) return null;
    return this.paired ? 'pair' : 'short';
  }

  update(dt: number, near: boolean, at: number, hiding: boolean): void {
    this.beat += dt;
    this.hold = Math.max(0, this.hold - dt);
    if (!hiding && !this.waits) { if (this.laid && this.counted) this.s.bank.lays(-this.laid); this.laid = 0; this.tells(); }
    if (this.busy || this.hold > 0) return;
    const { room, signedIn } = this.s.bank, elsewhere = this.s.chairs && at >= 0 && this.mine >= 0 && this.mine !== at && this.mine === this.was;
    if (signedIn && (this.owes || (elsewhere && this.beat > AGAIN))) { void this.ask('leave', this.was); return; }
    const wants = at >= 0 && (this.mine < 0 || room !== this.room) && this.s.bank.signedIn && this.grown !== false;
    if (wants && (this.wants !== 'join' || this.beat > AGAIN)) void this.ask('join', at);
    else if ((near || this.mine >= 0) && (this.stale || (this.waiting && Date.now() >= this.due! + SOON * 1000) || (this.mine >= 0 && this.beat >= BEAT))) { this.waiting = false; void this.ask('look', at); }
  }
}

export function tellTrouble(why: Trouble, key: (a: Action) => string): Saying {
  if (why === 'age') return { must: true, head: 'Are you 18 or older?', lines: ['Coins are for adults only', `${key('interact')} says yes, I am.`, 'You are asked only once.'] };
  if (why === 'sign') return { must: true, head: 'Sign in to play', lines: ['You are no longer signed in', 'Leave the house and sign in', 'at the front door.'] };
  if (why === 'short') return { must: true, head: 'The purse is empty', lines: ['The smallest bet is one coin', 'The house pays 1 to 3 a minute', 'while the door is open to everyone.'] };
  if (why === 'pair') return { must: true, head: 'Enough between you two', lines: [`${MOST_FROM_ONE} coins have changed hands`, 'More than that in one day', 'the house does not allow.'] };
  return { must: true, head: 'One moment', lines: ['The cashier is not answering', 'Your coins are safe.', 'The house tries again by itself.'] };
}
export const counting: Saying = { head: 'One moment', lines: ['The cashier counts your coins'] };
export const taken: Saying = { must: true, head: 'Not free yet', lines: ['Somebody only just left', 'This place is yours in a minute.', 'You need do nothing.'] };
export const twice: Saying = { must: true, head: 'You are here already', lines: ['Your account sits at this table', 'in another chair or window.', 'Get up there to play here.'] };
