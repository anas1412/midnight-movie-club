import type { WareId } from '../characters/pieces';
import type { Play, Seen } from '../play/cointable';
import type { User } from './account';
import { dayOf } from '../../server/limits.js';

export const EVERY = 61_000;
const today = (): number => dayOf(Date.now());
const GUEST = 'mmc.guest';

interface Held { coins: number; who: string; owned?: string[]; full?: boolean; table?: Seen }
const isHeld = (v: unknown): v is Held => Number.isInteger((v as Held | null)?.coins) && typeof (v as Held).who === 'string' && ((v as Held).owned === undefined || Array.isArray((v as Held).owned));

export class Purse {
  coins: number | null = null;
  full = false;
  private day = 0;
  private out = 0;
  private who = '';
  private asked = -Infinity;
  private line: Promise<unknown> = Promise.resolve();

  constructor(private show: (coins: number | null, gained: number, full: boolean) => void, private now: () => number = () => performance.now(), private owns: (pieces: readonly string[]) => void = () => {}, private refused: () => void = () => {}) { try { localStorage.removeItem(GUEST); } catch {} }

  get signedIn(): boolean { return this.who !== ''; }

  opens(user: User | null): Promise<unknown> {
    const who = user?.id ?? '';
    if (who === this.who) return Promise.resolve();
    this.who = who; this.asked = -Infinity; this.full = false; this.out = 0;
    this.holds(null);
    return who ? this.ask() : Promise.resolve();
  }

  glance(publicRoom: string): Promise<unknown> {
    if (this.full && this.day !== today()) { this.full = false; this.show(this.coins, 0, false); }
    if (!publicRoom || !this.who) { this.asked = -Infinity; return Promise.resolve(); }
    if (this.now() - this.asked < EVERY) return Promise.resolve();
    this.asked = this.now();
    return this.ask({ room: publicRoom });
  }

  async buys(piece: WareId): Promise<'sold' | 'short' | 'no answer'> {
    const held = await this.ask({ piece });
    return !held ? 'no answer' : held.owned?.includes(piece) ? 'sold' : 'short';
  }

  async plays(play: Play & { room: string }): Promise<{ coins: number; table: Seen } | null> {
    if (!this.who && (!play.room || play.what !== 'look')) return null;
    const held = await this.ask(play);
    return held?.table ? { coins: held.coins, table: held.table } : null;
  }

  counts(coins: number): void { this.out = 0; if (this.who && coins !== this.coins) this.holds(coins); }
  lays(coins: number): void { if (this.who && this.coins !== null) { this.out += coins; this.holds(this.coins - coins); } }

  private ask(about?: { room: string } | { piece: WareId } | (Play & { room: string })): Promise<Held | null> {
    const { who } = this, playing = !!about && 'game' in about, turn = this.line.then(async () => {
      try {
        const answer = await fetch('/api/coins', { ...(about && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who, ...about }) }), signal: AbortSignal.timeout(8000) });
        if ((answer.status === 401 || answer.status === 409) && who && who === this.who) this.refused();
        const held: unknown = answer.ok ? await answer.json() : null;
        if (!isHeld(held) || held.who !== who || who !== this.who) return null;
        if (!playing) { this.full = held.full === true; this.day = today(); this.holds(this.out ? this.coins : held.coins); }
        if (held.owned) this.owns(held.owned);
        return held;
      } catch { return null; }
    });
    this.line = turn;
    return turn;
  }

  private holds(coins: number | null): void {
    const gained = coins !== null && this.coins !== null ? coins - this.coins : 0;
    this.coins = coins;
    this.show(coins, gained, this.full);
  }
}
