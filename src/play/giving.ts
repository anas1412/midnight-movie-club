export type Offer = readonly [to: number, n: number];
export type Answer = readonly [from: number, n: number, yes: number];

export const STANDS = 12, REPEATED = 4, LATE = 2;
export const NEAR = 1.9;

export class Giving {
  private mine: { to: number; n: number; t: number } | null = null;
  private last: { to: number; n: number; t: number } | null = null;
  private said: { a: Answer; t: number } | null = null;
  private heard = new Map<number, Offer>();
  private done = new Map<number, number>();
  private n: number;
  constructor(start = Math.floor(Math.random() * 90)) { this.n = start; }

  get to(): number | null { return this.mine?.to ?? null; }
  get told(): { o?: number[]; k?: number[] } { return { ...(this.mine && { o: [this.mine.to, this.mine.n] }), ...(this.said && { k: [...this.said.a] }) }; }

  offer(to: number): void { this.n = (this.n + 1) % 100; this.mine = { to, n: this.n, t: 0 }; this.last = null; }
  withdraw(): void { if (this.mine) this.last = { ...this.mine, t: 0 }; this.mine = null; }
  tick(dt: number): boolean {
    if (this.said && (this.said.t += dt) > REPEATED) this.said = null;
    if (this.last && (this.last.t += dt) > LATE) this.last = null;
    if (this.mine && (this.mine.t += dt) > STANDS) { this.withdraw(); return true; }
    return false;
  }

  hear(by: number, me: number, o?: readonly number[], k?: readonly number[]): 'taken' | 'refused' | null {
    if (o) this.heard.set(by, [o[0], o[1]]); else this.heard.delete(by);
    if (!k || k[0] !== me) return null;
    for (const mine of [this.mine, this.last]) if (mine && mine.to === by && mine.n === k[1]) { this.mine = this.last = null; return k[2] ? 'taken' : 'refused'; }
    return null;
  }
  from(me: number): number | null {
    for (const [by, [to, n]] of this.heard) if (to === me && by !== me && this.done.get(by) !== n) return by;
    return null;
  }
  answer(by: number, yes: boolean): void {
    const offer = this.heard.get(by);
    if (!offer) return;
    this.done.set(by, offer[1]);
    this.said = { a: [by, offer[1], yes ? 1 : 0], t: 0 };
  }
  forget(i?: number): void {
    if (i === undefined) { this.heard.clear(); this.done.clear(); this.mine = this.last = this.said = null; return; }
    this.heard.delete(i); this.done.delete(i);
    if (this.mine?.to === i) this.mine = null;
  }
}
