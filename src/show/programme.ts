import { MOVED, type Ask, type Clip, type Reel } from '../net/protocol';

export const PATIENCE = 6000;
export const EXCUSED = 60000;
export const AWAY = 30000;
export const LEAD = 12, EDGE = 8;
export const GIVEN_UP = 60000;
export const LINE = 20;

export const placeOf = (r: Reel, now: number): number => {
  const at = r.at + (r.paused || r.hold ? 0 : (Math.max(0, now - r.t) / 1000) * r.rate);
  return r.long > 0 && !r.live ? Math.min(at, r.long) : at;
};

export const ownerOf = (reel: Reel, host: number, here: readonly number[]): number => (here.includes(reel.clip.by) ? reel.clip.by : host);
export const holderOf = (reel: Reel, host: number, here: readonly number[]): number => (here.includes(reel.run) ? reel.run : ownerOf(reel, host, here));
export const may = (reel: Reel | null, by: number, host: number, here: readonly number[], ask: Ask['do']): boolean => {
  if (!reel) return false;
  const owner = ownerOf(reel, host, here);
  if (ask === 'words' || ask === 'shift') return by === owner;
  return by === holderOf(reel, host, here) || ((ask === 'give' || ask === 'stop' || ask === 'next') && (by === host || by === owner));
};

export class Programme {
  reel: Reel | null = null;
  next: Clip[] = [];
  private mark = 0;
  private waiting = new Set<number>();
  private since = 0;
  private excused = new Map<number, number>();
  private away = new Map<number, number>();
  private ready = Infinity;
  private dry = 0;

  constructor(private tell: () => void, private everyone: () => number[]) {}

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
      if (ask.id !== r.clip.id) return false;
      if (ask.do === 'words') this.set({ words: ask.ref });
      else this.set({ shifts: [...r.shifts.filter(([code]) => code !== ask.code), [ask.code, ask.by] as [string, number]].slice(-MOVED) });
      return true;
    }
    if (ask.do === 'stop') { this.stop(); return true; }
    if (ask.do === 'next') { this.advance(now); return true; }
    if (ask.do === 'repeat') {
      if (r.live) return false;
      this.set({ again: ask.on });
      return true;
    }
    const at = placeOf(r, now);
    if (ask.do === 'pause') this.set({ at, t: now, paused: true, hold: false });
    else if (ask.do === 'play') this.set({ at, t: now, paused: false });
    else if (ask.do === 'rate') this.set({ at, t: now, rate: ask.rate });
    else if (r.live) return false;
    else this.skip(Math.max(0, Math.min(ask.at, r.long > 0 ? r.long - 1 : Infinity, this.ready - EDGE)), now);
    return true;
  }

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

  tick(now: number): void {
    for (const [i, since] of this.away) if (now - since > AWAY) { this.away.delete(i); this.disown(i); }
    const r = this.reel;
    if (!r) return;
    if (this.awaits(r, now)) return;
    if (r.hold && now - this.since > PATIENCE) this.release(now);
    else if (!r.live && r.long > 0 && !r.paused && !r.hold && r.at + ((now - r.t) / 1000) * r.rate > r.long + 1) this.ended(r.clip.id, now);
  }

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

  learn(id: string, about: { title?: string; long?: number; live?: boolean; ready?: number }, now = 0): void {
    const r = this.reel;
    if (!r || r.clip.id !== id) return;
    if (about.ready !== undefined && about.ready !== this.ready) { this.ready = about.ready; if (this.dry) this.dry = now; }
    const title = r.clip.title || about.title || '', live = about.live ?? r.live, long = live ? 0 : about.long || r.long;
    if (title === r.clip.title && live === r.live && Math.abs(long - r.long) < 1) return;
    this.reel = { ...r, clip: { ...r.clip, title }, live, long };
    this.tell();
  }

  ended(id: string, now: number): void {
    if (this.reel?.clip.id !== id) return;
    if (this.reel.again && !this.reel.live) this.skip(0, now); else this.advance(now);
  }

  over(id: string, now: number): void {
    if (this.reel?.clip.id === id) this.advance(now);
  }

  stop(): void {
    if (!this.reel) return;
    this.reel = null;
    this.tell();
  }

  adopt(reel: Reel | null, next: Clip[], now: number): void {
    this.next = [...next];
    this.mark = Math.max(this.mark, reel?.mark ?? 0);
    this.reel = reel && { ...reel, at: placeOf(reel, now), t: now, hold: false };
    this.waiting.clear(); this.excused.clear(); this.away.clear();
    this.ready = Infinity; this.dry = 0;
  }

  present(everyone: number[], now: number): void {
    const here = new Set(everyone);
    for (const i of this.waiting) if (!here.has(i)) this.waiting.delete(i);
    for (const i of this.excused.keys()) if (!here.has(i)) this.excused.delete(i);
    for (const i of [...this.next.map((c) => c.by), ...(this.reel ? [this.reel.clip.by, this.reel.run] : [])]) if (i >= 0 && !here.has(i) && !this.away.has(i)) this.away.set(i, now);
    for (const i of here) this.away.delete(i);
    if (this.reel?.hold && this.waiting.size === 0) this.release(now);
  }

  private disown(i: number): void {
    this.rename(i, -1);
  }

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
