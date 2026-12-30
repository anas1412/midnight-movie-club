import type { Action } from '../core/bindings';
import type { Saying } from '../world/props/signs';

export interface Play { game: 'blackjack' | 'roulette'; what: string; at: number; spot: number }
export interface Seen { v: number; rest: number | null; mine: number; grown: boolean; may: number; state: unknown }
export interface Bank { readonly signedIn: boolean; plays(play: Play): Promise<{ coins: number; table: Seen } | null>; counts(coins: number): void }
export type Trouble = 'away' | 'sign' | 'age' | 'short' | 'enough';

export const isSeen = (v: unknown): v is Seen => {
  const s = v as Seen | null, whole = (n: unknown): boolean => Number.isInteger(n);
  return typeof s === 'object' && s !== null && whole(s.v) && (s.rest === null || (whole(s.rest) && s.rest >= 0)) && whole(s.mine) && typeof s.grown === 'boolean' && whole(s.may) && s.state !== undefined;
};
const BEAT = 20, SOON = 0.35, AGAIN = 4, LEAST = 10;

export class CoinTable<T> {
  state: T | null = null;
  mine = -1;
  coins: number | null = null;
  private n = 0;
  private counted = true;
  private v = 0;
  private may = 0;
  private grown: boolean | null = null;
  private away = false;
  private stale = false;
  private busy = false;
  private rest = Infinity;
  private beat = 0;
  private hold = 0;
  private asked = 0;
  private wants = '';

  constructor(private game: Play['game'], private bank: Bank, private is: (v: unknown) => v is T, private show: () => void, private stir: () => void) {}

  get on(): boolean { return this.n > 0; }
  get waits(): boolean { return this.busy && this.wants !== 'look'; }

  hint(n: number): void {
    if (n === this.n) return;
    if (!n) { this.leave(); this.n = 0; this.state = null; this.mine = -1; this.v = 0; this.coins = null; this.asked++; this.busy = false; return; }
    this.n = n; this.stale = true;
  }
  leave(): void {
    if (this.on && this.mine >= 0) void this.ask('leave', this.mine);
    this.mine = -1;
  }

  async ask(what: string, at: number, spot = 0): Promise<void> {
    if (what === 'look' && this.busy) return;
    const turn = ++this.asked;
    this.busy = true; this.stale = false; this.beat = 0; this.wants = what;
    const answer = await this.bank.plays({ game: this.game, what, at: Math.max(0, at), spot });
    if (!this.on || (turn !== this.asked && !answer)) return;
    if (turn === this.asked) this.busy = false;
    const seen = answer?.table;
    if (!answer || !isSeen(seen) || !this.is(seen.state)) { this.away = true; this.hold = AGAIN; this.stale = true; this.show(); return; }
    this.away = false;
    if (seen.v < this.v) return;
    const news = seen.v !== this.v;
    this.v = seen.v; this.mine = seen.mine; this.may = seen.may; this.coins = answer.coins; this.counted = false; this.rest = seen.rest === null ? Infinity : seen.rest / 1000 + SOON;
    if (this.bank.signedIn) this.grown = seen.grown;
    this.state = seen.state;
    this.show();
    if (news && what !== 'look') this.stir();
  }

  trouble(at: number): Trouble | null {
    if (!this.on || at < 0) return null;
    if (!this.bank.signedIn) return 'sign';
    if (this.away) return 'away';
    if (this.grown === false) return 'age';
    return this.may < LEAST && this.mine >= 0 && this.coins !== null ? (this.coins < LEAST ? 'short' : 'enough') : null;
  }

  update(dt: number, near: boolean, at: number, hiding: boolean): void {
    if (!this.on) return;
    this.hold = Math.max(0, this.hold - dt); this.beat += dt; this.rest -= dt;
    if (!this.counted && !hiding && this.coins !== null && this.bank.signedIn) { this.counted = true; this.bank.counts(this.coins); }
    if (this.busy || this.hold > 0) return;
    const wants = at >= 0 && this.mine < 0 && this.bank.signedIn && this.grown !== false;
    if (wants && (this.wants !== 'join' || this.beat > AGAIN)) void this.ask('join', at);
    else if ((near || this.mine >= 0) && (this.stale || this.rest <= 0 || (this.mine >= 0 && this.beat >= BEAT))) { this.rest = Infinity; void this.ask('look', at); }
  }
}

export function tellTrouble(why: Trouble, alone: boolean, key: (a: Action) => string): Saying {
  const back = alone ? `${key('subtitles')} goes back to free chips` : 'This table is playing for coins';
  if (why === 'age') return { head: 'Are you 18 or older?', lines: ['Coins are for adults only', `${key('interact')} says yes, I am.`, 'You are asked only once.'], foot: back };
  if (why === 'sign') return { head: 'Whose coins are these?', lines: ['Sign in to play for coins', 'You can sign in at the front door,', 'where you choose your name.'], foot: back };
  if (why === 'short') return { head: 'The purse is empty', lines: ['A bet takes ten coins', 'The house pays one a minute', 'while the door is open to everyone.'], foot: back };
  if (why === 'enough') return { head: 'Enough for today', lines: ['You have lost 200 coins', 'The house takes no more in one day.', 'Come back tomorrow.'], foot: back };
  return { head: 'One moment', lines: ['The cashier is not answering', 'Your coins are safe.', 'The house tries again by itself.'], foot: back };
}
export const switches = (on: boolean, key: (a: Action) => string): string => `${key('subtitles')} ${on ? 'goes back to free chips' : 'plays for your coins'}`;
export const counting: Saying = { head: 'One moment', lines: ['The cashier counts your coins'] };
