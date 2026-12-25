import { MOVED, type Ask, type Clip, type Reel } from '../net/protocol';

/** The longest everyone waits for somebody whose picture is still loading, in milliseconds. */
export const PATIENCE = 6000;
/** Whoever was waited for in the middle of a film is not waited for again for this long: one poor line must not keep stopping everyone. */
export const EXCUSED = 60000;
/** How long somebody may be out of the room and still have what they put on when they come back: long enough to change host, or mend a line. */
export const AWAY = 30000;
/** How far ahead, in seconds, a film that is still being sent has to be before it goes on after running dry, and how close to its end a skip may go. */
export const LEAD = 12, EDGE = 8;
/** How long a film that has run dry is waited for with nothing more of it coming, in milliseconds. */
export const GIVEN_UP = 60000;
/** How many clips may stand in line. */
export const LINE = 20;

/** How far into the clip the room is at `now`, by the host's clock. */
export const placeOf = (r: Reel, now: number): number => {
  const at = r.at + (r.paused || r.hold ? 0 : (Math.max(0, now - r.t) / 1000) * r.rate);
  return r.long > 0 && !r.live ? Math.min(at, r.long) : at;
};

/** Whose `reel` is: whoever put it on, or the host while they are out of the room. */
export const ownerOf = (reel: Reel, host: number, here: readonly number[]): number => (here.includes(reel.clip.by) ? reel.clip.by : host);
/** Who has the remote, and with it the say over pausing, skipping and speed: one person at a time. It is its owner's until handed on, and again while whoever has it is out. */
export const holderOf = (reel: Reel, host: number, here: readonly number[]): number => (here.includes(reel.run) ? reel.run : ownerOf(reel, host, here));
/** Whether guest `by` may do `ask` to what is on. The host and its owner may always stop it, and hand the remote on or take it back. */
export const may = (reel: Reel | null, by: number, host: number, here: readonly number[], ask: Ask['do']): boolean => {
  if (!reel) return false;
  const owner = ownerOf(reel, host, here);
  if (ask === 'words' || ask === 'shift') return by === owner;
  return by === holderOf(reel, host, here) || ((ask === 'give' || ask === 'stop' || ask === 'next') && (by === host || by === owner));
};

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
  /** Seconds of the clip that have been sent, and since when it has stood still for want of more; 0 while it does not. */
  private ready = Infinity;
  private dry = 0;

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
    const here = this.everyone();
    if (!r || !may(r, by, host, here, ask.do)) return false;
    if (ask.do === 'give') {
      if (!here.includes(ask.to)) return false;
      this.set({ run: ask.to === r.clip.by ? -1 : ask.to });
      return true;
    }
    if (ask.do === 'words' || ask.do === 'shift') {
      // What was on when it was asked for may be over.
      if (ask.id !== r.clip.id) return false;
      if (ask.do === 'words') this.set({ words: ask.ref });
      else this.set({ shifts: [...r.shifts.filter(([code]) => code !== ask.code), [ask.code, ask.by] as [string, number]].slice(-MOVED) });
      return true;
    }
    if (ask.do === 'stop') { this.stop(); return true; }
    if (ask.do === 'next') { this.advance(now); return true; }
    if (ask.do === 'repeat') {
      // A live stream has no end to start over from.
      if (r.live) return false;
      this.set({ again: ask.on });
      return true;
    }
    // From here on the clip carries on from where it has got to.
    const at = placeOf(r, now);
    if (ask.do === 'pause') this.set({ at, t: now, paused: true, hold: false });
    else if (ask.do === 'play') this.set({ at, t: now, paused: false });
    else if (ask.do === 'rate') this.set({ at, t: now, rate: ask.rate });
    else if (r.live) return false;
    else this.skip(Math.max(0, Math.min(ask.at, r.long > 0 ? r.long - 1 : Infinity, this.ready - EDGE)), now);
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
    if (this.awaits(r, now)) return;
    if (r.hold && now - this.since > PATIENCE) this.release(now);
    // Past its end by a little: every player has shown the last picture.
    else if (!r.live && r.long > 0 && !r.paused && !r.hold && r.at + ((now - r.t) / 1000) * r.rate > r.long + 1) this.ended(r.clip.id, now);
  }

  /** Keeps everyone where they are when a film has not come in as far as they have watched. Answers whether it does. */
  private awaits(r: Reel, now: number): boolean {
    const at = placeOf(r, now);
    if (!this.dry) {
      if (r.paused || at < this.ready - 1) return false;
      this.dry = now;
    }
    if (this.ready >= (r.long > 0 ? Math.min(r.long - 1, at + LEAD) : at + LEAD)) {
      this.dry = 0;
      if (r.hold) this.release(now);
    } else if (now - this.dry > GIVEN_UP) this.advance(now);
    else if (!r.paused && !r.hold) this.set({ at, t: now, hold: true });
    return true;
  }

  /** What the host's own player has found out about clip `id`. */
  learn(id: string, about: { title?: string; long?: number; live?: boolean; ready?: number }, now = 0): void {
    const r = this.reel;
    if (!r || r.clip.id !== id) return;
    if (about.ready !== undefined && about.ready !== this.ready) { this.ready = about.ready; if (this.dry) this.dry = now; }
    const title = r.clip.title || about.title || '', live = about.live ?? r.live, long = live ? 0 : about.long || r.long;
    if (title === r.clip.title && live === r.live && Math.abs(long - r.long) < 1) return;
    this.reel = { ...r, clip: { ...r.clip, title }, live, long };
    this.tell();
  }

  /** Clip `id` has been played to its end: over again if it is to be repeated, and otherwise on to the one after it. */
  ended(id: string, now: number): void {
    if (this.reel?.clip.id !== id) return;
    if (this.reel.again && !this.reel.live) this.skip(0, now); else this.advance(now);
  }

  /** Clip `id` cannot be played: on to the one after it, repeated or not. */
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
    this.ready = Infinity; this.dry = 0;
  }

  /** Who is here now. Whoever has left is not waited for, and what they put on is before long the host's to run. */
  present(everyone: number[], now: number): void {
    const here = new Set(everyone);
    for (const i of this.waiting) if (!here.has(i)) this.waiting.delete(i);
    for (const i of this.excused.keys()) if (!here.has(i)) this.excused.delete(i);
    for (const i of [...this.next.map((c) => c.by), ...(this.reel ? [this.reel.clip.by, this.reel.run] : [])]) if (i >= 0 && !here.has(i) && !this.away.has(i)) this.away.set(i, now);
    for (const i of here) this.away.delete(i);
    if (this.reel?.hold && this.waiting.size === 0) this.release(now);
  }

  /** What guest `i` put on belongs to nobody now, and the remote they had goes back. */
  private disown(i: number): void {
    this.rename(i, -1);
  }

  /** Whoever played guest `from` plays `to` now. */
  rename(from: number, to: number): void {
    const same = (c: Clip): Clip => (c.by === from ? { ...c, by: to } : c);
    this.next = this.next.map(same);
    if (this.reel) this.reel = { ...this.reel, clip: same(this.reel.clip), run: this.reel.run === from ? to : this.reel.run };
    if (this.waiting.delete(from)) this.waiting.add(to);
    const e = this.excused.get(from);
    if (e !== undefined) { this.excused.delete(from); this.excused.set(to, e); }
    this.tell();
  }

  private start(clip: Clip, now: number): void {
    this.ready = Infinity; this.dry = 0;
    this.reel = { clip, at: clip.from, t: now, rate: 1, paused: false, hold: true, again: false, mark: ++this.mark, live: false, long: 0, run: -1, words: '', shifts: [] };
    this.wait(now);
    this.tell();
  }

  private skip(at: number, now: number): void {
    this.dry = 0;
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
