import type { Ask, Clip, Reel } from '../net/protocol';

/** The longest everyone waits for somebody whose picture is still loading, in milliseconds. */
export const PATIENCE = 6000;
/** Whoever was waited for in the middle of a film is not waited for again for this long: one poor line must not keep stopping everyone. */
export const EXCUSED = 60000;
/** How long somebody may be out of the room and still have what they put on when they come back: long enough to change host, or mend a line. */
export const AWAY = 30000;
/** How many clips may stand in line. */
export const LINE = 20;

/** How far into the clip the room is at `now`, by the host's clock. */
export const placeOf = (r: Reel, now: number): number => {
  const at = r.at + (r.paused || r.hold ? 0 : (Math.max(0, now - r.t) / 1000) * r.rate);
  return r.long > 0 && !r.live ? Math.min(at, r.long) : at;
};

/** Whether guest `by` may pause, skip and stop `reel`: whoever put it on, and the host. */
export const mayRun = (reel: Reel | null, by: number, host: number): boolean => reel !== null && (by === host || by === reel.clip.by);

/**
 * What is on the big screen and what comes after it. The host's browser alone decides it (so does the
 * browser of somebody alone in the house) and tells the rest; nobody sends a picture, everybody plays the clip
 * for themselves and keeps to the time worked out from here. It holds no player: only the plan.
 */
export class Programme {
  reel: Reel | null = null;
  next: Clip[] = [];
  /** Goes up with every start and every skip, so that a late word about the last one is not taken for this one. */
  private mark = 0;
  private waiting = new Set<number>();
  private since = 0;
  private excused = new Map<number, number>();
  /** Since when each guest who has something on or in line has been out of the room. */
  private away = new Map<number, number>();

  /** `tell` is called with every change; `everyone` is who is in the room. */
  constructor(private tell: () => void, private everyone: () => number[]) {}

  /** Someone, `by`, asks for something. Answers whether it was done. */
  ask(by: number, host: number, locked: boolean, ask: Ask, now: number): boolean {
    if (ask.do === 'add') {
      if ((locked && by !== host) || this.next.length >= LINE) return false;
      const clip = { ...ask.clip, by };
      if (this.reel) { this.next.push(clip); this.tell(); } else this.start(clip, now);
      return true;
    }
    if (ask.do === 'drop') {
      const i = this.next.findIndex((c) => c.id === ask.id);
      if (i < 0 || (by !== host && by !== this.next[i].by)) return false;
      this.next.splice(i, 1);
      this.tell();
      return true;
    }
    const r = this.reel;
    if (!r || !mayRun(r, by, host)) return false;
    if (ask.do === 'stop') { this.stop(); return true; }
    if (ask.do === 'next') { this.advance(now); return true; }
    // From here on the clip carries on from where it has got to.
    const at = placeOf(r, now);
    if (ask.do === 'pause') this.set({ at, t: now, paused: true, hold: false });
    else if (ask.do === 'play') this.set({ at, t: now, paused: false });
    else if (ask.do === 'rate') this.set({ at, t: now, rate: ask.rate });
    else if (r.live) return false;
    else this.skip(Math.max(0, r.long > 0 ? Math.min(ask.at, Math.max(0, r.long - 1)) : ask.at), now);
    return true;
  }

  /** Guest `by`'s picture is up at `mark` (`ok`), or has stopped to load. */
  cue(by: number, mark: number, ok: boolean, now: number): void {
    const r = this.reel;
    if (!r || mark !== r.mark) return;
    if (ok) {
      if (this.waiting.delete(by) && r.hold && this.waiting.size === 0) this.release(now);
      return;
    }
    if (r.paused || r.live) return;
    if (r.hold) { this.waiting.add(by); return; }
    if (now - (this.excused.get(by) ?? -Infinity) < EXCUSED) return;
    this.excused.set(by, now);
    this.waiting = new Set([by]);
    this.since = now;
    this.set({ at: placeOf(r, now), t: now, hold: true });
  }

  /** Called a few times a second: ends a wait that has gone on long enough, and a clip that has run out. */
  tick(now: number): void {
    for (const [i, since] of this.away) if (now - since > AWAY) { this.away.delete(i); this.disown(i); }
    const r = this.reel;
    if (!r) return;
    if (r.hold && now - this.since > PATIENCE) this.release(now);
    // Past its end by a little: every player has shown the last picture.
    else if (!r.live && r.long > 0 && !r.paused && !r.hold && r.at + ((now - r.t) / 1000) * r.rate > r.long + 1) this.advance(now);
  }

  /** What the host's own player has found out about clip `id`. */
  learn(id: string, about: { title?: string; long?: number; live?: boolean }): void {
    const r = this.reel;
    if (!r || r.clip.id !== id) return;
    const title = r.clip.title || about.title || '', live = about.live ?? r.live, long = live ? 0 : about.long || r.long;
    if (title === r.clip.title && live === r.live && Math.abs(long - r.long) < 1) return;
    this.reel = { ...r, clip: { ...r.clip, title }, live, long };
    this.tell();
  }

  /** Clip `id` cannot be played, or has ended: on to the one after it. */
  over(id: string, now: number): void {
    if (this.reel?.clip.id === id) this.advance(now);
  }

  stop(): void {
    if (!this.reel) return;
    this.reel = null;
    this.tell();
  }

  /** Takes over from another host, or from none: `reel` with its time already by this browser's clock. */
  adopt(reel: Reel | null, next: Clip[], now: number): void {
    this.next = [...next];
    this.mark = Math.max(this.mark, reel?.mark ?? 0);
    this.reel = reel && { ...reel, at: placeOf(reel, now), t: now, hold: false };
    this.waiting.clear(); this.excused.clear(); this.away.clear();
  }

  /** Who is here now. Whoever has left is not waited for, and what they put on is before long the host's to run. */
  present(everyone: number[], now: number): void {
    const here = new Set(everyone);
    for (const i of this.waiting) if (!here.has(i)) this.waiting.delete(i);
    for (const i of this.excused.keys()) if (!here.has(i)) this.excused.delete(i);
    for (const c of [...this.next, ...(this.reel ? [this.reel.clip] : [])]) if (c.by >= 0 && !here.has(c.by) && !this.away.has(c.by)) this.away.set(c.by, now);
    for (const i of here) this.away.delete(i);
    if (this.reel?.hold && this.waiting.size === 0) this.release(now);
  }

  /** What guest `i` put on belongs to nobody now. */
  private disown(i: number): void {
    this.rename(i, -1);
  }

  /** Whoever played guest `from` plays `to` now. */
  rename(from: number, to: number): void {
    const same = (c: Clip): Clip => (c.by === from ? { ...c, by: to } : c);
    this.next = this.next.map(same);
    if (this.reel) this.reel = { ...this.reel, clip: same(this.reel.clip) };
    if (this.waiting.delete(from)) this.waiting.add(to);
    const e = this.excused.get(from);
    if (e !== undefined) { this.excused.delete(from); this.excused.set(to, e); }
    this.tell();
  }

  private start(clip: Clip, now: number): void {
    this.reel = { clip, at: clip.from, t: now, rate: 1, paused: false, hold: true, mark: ++this.mark, live: false, long: 0 };
    this.wait(now);
    this.tell();
  }

  private skip(at: number, now: number): void {
    // Everyone sets off together again; a clip that is paused has nobody to wait for.
    if (!this.reel!.paused) this.wait(now);
    this.set({ at, t: now, mark: ++this.mark, hold: !this.reel!.paused });
  }

  private wait(now: number): void {
    this.waiting = new Set(this.everyone());
    this.since = now;
  }

  private release(now: number): void {
    this.waiting.clear();
    this.set({ t: now, hold: false });
  }

  private advance(now: number): void {
    const clip = this.next.shift();
    if (clip) this.start(clip, now); else this.stop();
  }

  private set(change: Partial<Reel>): void {
    this.reel = { ...this.reel!, ...change };
    this.tell();
  }
}
