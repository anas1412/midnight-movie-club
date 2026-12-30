import type { Action } from '../core/bindings';
import type { Saying } from '../world/props/signs';
import type { Pays, Turn } from './pays';

export type GameName = 'blackjack' | 'roulette' | 'darts' | 'chess' | 'slots';
export interface Play { game: GameName; pays: 'chips' | 'coins'; what: string; at: number; spot: number }
export interface Seen { v: number; rest: number | null; mine: number; grown: boolean; may: number; pair?: boolean; state: unknown }
export interface Bank { readonly signedIn: boolean; plays(play: Play): Promise<{ coins: number; table: Seen } | null>; counts(coins: number): void }
export type Trouble = 'away' | 'sign' | 'age' | 'out' | 'short' | 'enough' | 'pair';

export const isSeen = (v: unknown): v is Seen => {
  const s = v as Seen | null, whole = (n: unknown): boolean => Number.isInteger(n);
  return typeof s === 'object' && s !== null && whole(s.v) && (s.rest === null || (whole(s.rest) && s.rest >= 0)) && whole(s.mine) && typeof s.grown === 'boolean' && whole(s.may) && (s.pair === undefined || typeof s.pair === 'boolean') && s.state !== undefined;
};
const BEAT = 20, SOON = 0.35, AGAIN = 4, LEAST = 10, PROBE = 60, TRIES = { chips: 1, coins: 2, known: 3 };

export interface Serving<T> {
  game: GameName;
  bank: Bank;
  is(v: unknown): v is T;
  runs(state: T, mine: number): boolean;
  show(): void;
  turn(what: Turn): void;
}

export class CoinTable<T> {
  state: T | null = null;
  mine = -1;
  held: number | null = null;
  pays: Pays = 'chips';
  private told: Pays = 'chips';
  private look = 0;
  private counted = true;
  private v = 0;
  private may = 0;
  private paired = false;
  private grown: boolean | null = null;
  private fails = 0;
  private stale = true;
  private busy = false;
  private rest = Infinity;
  private beat = 0;
  private hold = 0;
  private asked = 0;
  private wants = '';

  constructor(private s: Serving<T>) {}

  get on(): boolean { return this.pays !== 'house'; }
  get waits(): boolean { return this.busy && this.wants !== 'look'; }
  get away(): boolean { return this.fails > 0; }
  private get runs(): boolean { return this.state !== null && this.mine >= 0 && this.s.runs(this.state, this.mine); }

  hint(pays: Pays, look: number): void {
    if (look !== this.look) { this.look = look; this.stale = true; }
    this.told = pays;
    this.follow();
  }
  private follow(): boolean {
    if (this.told === this.pays || (this.on && this.mine >= 0 && !this.away && (this.told === 'house' || this.runs))) return false;
    this.leave();
    this.pays = this.told; this.state = null; this.v = 0; this.held = null; this.fails = 0; this.paired = false; this.grown = null; this.hold = 0; this.asked++; this.busy = false; this.wants = ''; this.stale = true; this.beat = 0; this.rest = Infinity;
    return true;
  }
  leave(): void {
    if (this.on && this.mine >= 0) void this.ask('leave', this.mine);
    this.mine = -1;
  }

  async ask(what: string, at: number, spot = 0): Promise<void> {
    if (this.pays === 'house' || (what === 'look' && this.busy)) return;
    const turn = ++this.asked, { pays } = this;
    this.busy = true; this.stale = false; this.beat = 0; this.wants = what;
    const answer = await this.s.bank.plays({ game: this.s.game, pays, what, at: Math.max(0, at), spot });
    if (pays !== this.pays || (turn !== this.asked && !answer)) return;
    if (turn === this.asked) this.busy = false;
    const seen = answer?.table, state: unknown = isSeen(seen) ? { ...(seen.state as object), pays: 'house', look: 0 } : null;
    if (!answer || !isSeen(seen) || !this.s.is(state)) { this.fails++; this.hold = AGAIN; this.stale = true; this.s.show(); return; }
    this.fails = 0;
    if (seen.v < this.v) return;
    const news = seen.v !== this.v;
    this.v = seen.v; this.mine = seen.mine; this.may = seen.may; this.paired = seen.pair ?? false; this.held = answer.coins; this.counted = pays !== 'coins'; this.rest = seen.rest === null ? Infinity : seen.rest / 1000 + SOON;
    if (pays === 'chips' || this.s.bank.signedIn) this.grown = seen.grown;
    this.state = state;
    this.follow();
    this.s.show();
    if (news && what !== 'look') this.s.turn('stir');
  }

  trouble(at: number): Trouble | null {
    if (!this.on || at < 0) return null;
    if (this.pays === 'coins' && !this.s.bank.signedIn) return 'sign';
    if (this.away) return 'away';
    if (this.grown === false) return 'age';
    if (this.may >= LEAST || this.mine < 0 || this.held === null) return null;
    return this.paired ? 'pair' : this.pays === 'chips' ? 'out' : this.held < LEAST ? 'short' : 'enough';
  }

  private async probe(at: number): Promise<void> {
    const { asked } = this;
    if ((await this.s.bank.plays({ game: this.s.game, pays: 'chips', what: 'look', at, spot: 0 })) && !this.on && asked === this.asked) this.s.turn('chips');
  }

  update(dt: number, near: boolean, at: number, hiding: boolean): void {
    this.beat += dt;
    if (!this.on) { if (at >= 0 && this.beat >= PROBE) { this.beat = 0; void this.probe(at); } return; }
    if (this.follow()) { this.s.show(); return; }
    this.hold = Math.max(0, this.hold - dt); this.rest -= dt;
    if (!this.counted && !hiding && this.held !== null && this.s.bank.signedIn) { this.counted = true; this.s.bank.counts(this.held); }
    if (at >= 0 && this.fails >= (this.v ? TRIES.known : TRIES[this.pays === 'coins' ? 'coins' : 'chips'])) { this.fails = 1; this.s.turn('house'); return; }
    if (this.busy || this.hold > 0) return;
    const wants = at >= 0 && this.mine < 0 && (this.pays === 'chips' || this.s.bank.signedIn) && this.grown !== false;
    if (wants && (this.wants !== 'join' || this.beat > AGAIN)) void this.ask('join', at);
    else if ((near || this.mine >= 0) && (this.stale || this.rest <= 0 || (this.mine >= 0 && this.beat >= BEAT))) { this.rest = Infinity; void this.ask('look', at); }
  }
}

export function tellTrouble(why: Trouble, alone: boolean, key: (a: Action) => string): Saying {
  const back = alone ? `${key('subtitles')} plays for chips` : 'This table is playing for coins';
  if (why === 'age') return { head: 'Are you 18 or older?', lines: ['Coins are for adults only', `${key('interact')} says yes, I am.`, 'You are asked only once.'], foot: back };
  if (why === 'sign') return { head: 'Whose coins are these?', lines: ['Sign in to play for coins', 'You can sign in at the front door,', 'where you choose your name.'], foot: back };
  if (why === 'short') return { head: 'The purse is empty', lines: ['A bet takes ten coins', 'The house pays one a minute', 'while the door is open to everyone.'], foot: back };
  if (why === 'enough') return { head: 'Enough for today', lines: ['You have lost 200 coins', 'The house takes no more in one day.', 'Come back tomorrow.'], foot: back };
  if (why === 'pair') return { head: 'Enough between you two', lines: ['100 coins have changed hands', 'More than that in one day', 'the house does not allow.'], foot: back };
  if (why === 'out') return { head: 'No chips left today', lines: ['Your 1,000 are gone', 'The cashier has a new stack for you', 'at midnight, Greenwich time.'], ...(alone && { foot: `${key('subtitles')} plays for coins` }) };
  return { head: 'One moment', lines: ['The cashier is not answering', 'What you have is safe.', 'The house tries again by itself.'] };
}
export const switches = (pays: Pays, key: (a: Action) => string): string => (pays === 'house' ? 'The cashier is out. These chips are lent' : `${key('subtitles')} plays for ${pays === 'chips' ? 'coins' : 'chips'}`);
export const counting = (pays: Pays): Saying => ({ head: 'One moment', lines: [`The cashier counts your ${pays === 'coins' ? 'coins' : 'chips'}`] });
