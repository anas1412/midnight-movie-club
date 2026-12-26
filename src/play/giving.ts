/**
 * Handing things over. A guest holds out what they have to one other, who takes it or says no. It is all told in what every browser
 * already says about its own guest (net/protocol.ts, `o` and `k`), so it asks nothing of whoever hosts.
 */
export type Offer = readonly [to: number, n: number];
/** Whose offer, which one, and whether it was taken (1) or not (0). */
export type Answer = readonly [from: number, n: number, yes: number];

/** Seconds an offer stands, an answer is repeated for, and an offer let go of may still turn out to have been taken. */
export const STANDS = 12, REPEATED = 4, LATE = 2;
/** How near the two have to be, in metres. */
export const NEAR = 1.9;

export class Giving {
  private mine: { to: number; n: number; t: number } | null = null;
  private last: { to: number; n: number; t: number } | null = null;
  private said: { a: Answer; t: number } | null = null;
  private heard = new Map<number, Offer>();
  /** Offers already answered, by who made them. */
  private done = new Map<number, number>();
  private n: number;
  constructor(start = Math.floor(Math.random() * 90)) { this.n = start; }

  /** Whom this guest is holding something out to. */
  get to(): number | null { return this.mine?.to ?? null; }
  /** What to tell the others. */
  get told(): { o?: number[]; k?: number[] } { return { ...(this.mine && { o: [this.mine.to, this.mine.n] }), ...(this.said && { k: [...this.said.a] }) }; }

  offer(to: number): void { this.n = (this.n + 1) % 100; this.mine = { to, n: this.n, t: 0 }; this.last = null; }
  withdraw(): void { if (this.mine) this.last = { ...this.mine, t: 0 }; this.mine = null; }
  /** Time passes; an offer nobody answers lapses. Says whether one just did. */
  tick(dt: number): boolean {
    if (this.said && (this.said.t += dt) > REPEATED) this.said = null;
    if (this.last && (this.last.t += dt) > LATE) this.last = null;
    if (this.mine && (this.mine.t += dt) > STANDS) { this.withdraw(); return true; }
    return false;
  }

  /** What guest `by` last said. Answers with what came of this guest's own offer to them, if that is news. */
  hear(by: number, me: number, o?: readonly number[], k?: readonly number[]): 'taken' | 'refused' | null {
    if (o) this.heard.set(by, [o[0], o[1]]); else this.heard.delete(by);
    if (!k || k[0] !== me) return null;
    for (const mine of [this.mine, this.last]) if (mine && mine.to === by && mine.n === k[1]) { this.mine = this.last = null; return k[2] ? 'taken' : 'refused'; }
    return null;
  }
  /** Who is holding something out to `me`, and has had no answer. */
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
  /** Guest `i` has gone, or everyone has. */
  forget(i?: number): void {
    if (i === undefined) { this.heard.clear(); this.done.clear(); this.mine = this.last = this.said = null; return; }
    this.heard.delete(i); this.done.delete(i);
    if (this.mine?.to === i) this.mine = null;
  }
}
