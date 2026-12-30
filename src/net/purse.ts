import type { User } from './account';

export const EVERY = 2 * 60_000;

interface Held { coins: number; who: string }
const isHeld = (v: unknown): v is Held => Number.isInteger((v as Held | null)?.coins) && typeof (v as Held).who === 'string';

export class Purse {
  coins: number | null = null;
  private who = '';
  private asked = -Infinity;

  constructor(private show: (coins: number | null, gained: number) => void, private now: () => number = () => performance.now()) {}

  opens(user: User | null): Promise<void> {
    const who = user?.id ?? '';
    if (who === this.who) return Promise.resolve();
    this.who = who; this.asked = -Infinity;
    this.holds(null);
    return who ? this.ask() : Promise.resolve();
  }

  glance(publicRoom: string): Promise<void> {
    if (!publicRoom || !this.who) { this.asked = -Infinity; return Promise.resolve(); }
    if (this.now() - this.asked < EVERY) return Promise.resolve();
    this.asked = this.now();
    return this.ask(publicRoom);
  }

  private async ask(room?: string): Promise<void> {
    const { who } = this;
    try {
      const answer = await fetch('/api/coins', { ...(room && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who, room }) }), signal: AbortSignal.timeout(8000) });
      const held: unknown = answer.ok ? await answer.json() : null;
      if (isHeld(held) && held.who === who && who === this.who) this.holds(held.coins);
    } catch {}
  }

  private holds(coins: number | null): void {
    const gained = coins !== null && this.coins !== null ? coins - this.coins : 0;
    this.coins = coins;
    this.show(coins, gained);
  }
}
