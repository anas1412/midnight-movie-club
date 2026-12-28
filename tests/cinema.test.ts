import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Added, Late } from '../src/film/late';
import type { Ask, Clip } from '../src/net/protocol';
import type { PlayerEvents, PlayerState, Subtitles, Track } from '../src/show/player';

class Pretend {
  static all: Pretend[] = [];
  state: PlayerState = 'paused';
  at: number; silent = false; gone = false; volume = -1; height = 0; shift = 0;
  long = 600; live = false; title = 'Metropolis'; ready = Infinity; pick = ''; skips = true; rate = 1;
  tracks: Track[] = []; added: Added[] = []; words: Subtitles | null = null;
  constructor(public kind: string, public ref: string, at: number, public on: PlayerEvents) { this.at = at; Pretend.all.push(this); }
  position(): number { return this.at; }
  play(): void { this.state = 'playing'; }
  pause(): void { this.state = 'paused'; }
  seek(at: number): void { this.at = at; }
  reload(at: number): void { this.at = at; }
  setRate(r: number): void { this.rate = r; }
  setVolume(v: number): void { this.volume = v; }
  hush(on: boolean): void { this.silent = on; }
  setSubtitles(s: Subtitles): void { this.words = s; }
  setAdded(t: Added[]): void { this.added = t; }
  setShift(s: number): void { this.shift = s; }
  setHeight(h: number): void { this.height = h; }
  dispose(): void { this.gone = true; }
}
vi.mock('../src/show/player', async (real) => ({
  ...(await real<object>()),
  TubePlayer: class extends Pretend { constructor(ref: string, at: number, on: PlayerEvents) { super('youtube', ref, at, on); } },
  FilePlayer: class extends Pretend { constructor(ref: string, on: PlayerEvents) { super('link', ref, 0, on); } },
}));
vi.mock('../src/show/film', () => ({ FilmPlayer: class extends Pretend { constructor(ref: string, on: PlayerEvents) { super('film', ref, 0, on); } } }));
const late = new Map<string, () => Promise<Late>>();
vi.mock('../src/film/late', async (real) => ({ ...(await real<object>()), fetchLate: (ref: string) => late.get(ref)!() }));
const { Cinema } = await import('../src/show/cinema');
type CinemaLike = InstanceType<typeof Cinema>;

const clip = (id: string, more: Partial<Clip> = {}): Clip => ({ id, kind: 'youtube', ref: `ref-${id}`, title: '', by: -1, from: 0, ...more });
const added = (code: string): Added => ({ code, name: code, cues: [] }) as unknown as Added;

class Seat {
  said: string[] = []; asks: Ask[] = []; cues: [number, boolean][] = []; shown: unknown[] = [];
  cinema: CinemaLike;
  skew = 0;
  constructor(public me: number, public room: Room) {
    this.cinema = new Cinema({
      now: () => performance.now() + (this.me === room.host ? 0 : this.skew), master: () => this.me === room.host, me: () => this.me, host: () => room.host, locked: () => room.locked, everyone: () => room.seats.map((s) => s.me),
      askHost: (a) => { this.asks.push(a); room.seats.find((s) => s.me === room.host)?.cinema.asked(this.me, structuredClone(a)); },
      tellCue: (mark, ok) => { this.cues.push([mark, ok]); room.seats.find((s) => s.me === room.host)?.cinema.cued(this.me, mark, ok); },
      tellReel: (reel, next) => { for (const s of room.seats) if (s !== this) s.cinema.hear(structuredClone(reel), structuredClone(next)); },
      changed: () => {}, say: (text) => { this.said.push(text); },
    }, { show: (p: unknown) => { this.shown.push(p); } } as never);
  }
  get player(): Pretend { return this.cinema.here as unknown as Pretend; }
}
class Room {
  host = 0; locked = false; seats: Seat[] = [];
  constructor(n: number) { for (let i = 0; i < n; i++) this.seats.push(new Seat(i, this)); for (const s of this.seats) s.cinema.setOn(true); }
}
const go = (ms: number): void => {
  for (let t = 0; t < ms; t += 200) { vi.advanceTimersByTime(200); for (const p of Pretend.all) if (p.state === 'playing' && !p.gone) p.at += 0.2 * p.rate; }
};
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

let room: Room, host: Seat, guest: Seat, other: Seat;
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); Pretend.all = []; late.clear(); room = new Room(3); [host, guest, other] = room.seats; });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('watching together', () => {
  it('gives everybody the same clip in a player of its kind, and all of them the same moment', () => {
    for (const kind of ['youtube', 'link', 'film'] as const) {
      expect(host.cinema.ask({ do: 'add', clip: clip(kind, { kind, from: 30 }) })).toBe(true);
      go(10_000);
      expect(room.seats.map((s) => [s.player.kind, s.player.ref])).toEqual(Array(3).fill([kind, `ref-${kind}`]));
      const at = room.seats.map((s) => s.player.at);
      expect(Math.min(...at)).toBeGreaterThan(35); expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.3);
      expect(at[1]).toBeCloseTo(guest.cinema.at, 0);
      host.cinema.ask({ do: 'stop' });
      expect(room.seats.every((s) => s.cinema.here === null)).toBe(true);
    }
    expect(Pretend.all.every((p) => p.gone)).toBe(true);
  });
  it('pauses, skips and goes on for everyone when the one with the remote says so', () => {
    guest.cinema.ask({ do: 'add', clip: clip('a') }); go(5000);
    expect(guest.cinema.mine).toBe(true); expect(other.cinema.mine).toBe(false);
    expect(guest.cinema.ask({ do: 'pause' })).toBe(true); go(1000);
    expect(room.seats.map((s) => s.player.state)).toEqual(['paused', 'paused', 'paused']);
    guest.cinema.ask({ do: 'seek', at: 300 }); guest.cinema.ask({ do: 'play' }); go(6000);
    for (const s of room.seats) { expect(s.player.at).toBeGreaterThan(302); expect(s.player.at).toBeLessThan(308); expect(s.player.state).toBe('playing'); }
  });
  it('does not even ask the host for what a guest may not do', () => {
    guest.cinema.ask({ do: 'add', clip: clip('a') }); go(3000);
    expect(other.cinema.ask({ do: 'pause' })).toBe(false); expect(other.asks).toEqual([]);
    room.locked = true;
    expect(other.cinema.ask({ do: 'add', clip: clip('b') })).toBe(false); expect(other.asks).toEqual([]);
    expect(host.cinema.ask({ do: 'add', clip: clip('b') })).toBe(true); expect(guest.cinema.next.map((c) => c.id)).toEqual(['b']);
  });
  it('says who holds the remote, and nobody while the screen is dark', () => {
    expect(guest.cinema.holder).toBe(-1); expect(guest.cinema.at).toBe(0); expect(guest.cinema.mine).toBe(false);
    guest.cinema.ask({ do: 'add', clip: clip('a') });
    expect(other.cinema.holder).toBe(1);
    guest.cinema.ask({ do: 'give', to: 2 });
    expect(room.seats.map((s) => s.cinema.holder)).toEqual([2, 2, 2]); expect(other.cinema.mine).toBe(true);
  });
  it('goes on to the next clip when the host\'s own has ended, and not when a guest\'s has', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') }); host.cinema.ask({ do: 'add', clip: clip('b') }); go(3000);
    guest.player.on.ended(); expect(host.cinema.reel!.clip.id).toBe('a');
    host.player.on.ended(); expect(room.seats.map((s) => s.player.ref)).toEqual(['ref-b', 'ref-b', 'ref-b']);
  });
  it('says once why a clip cannot be played, and only the host moves the room on for it', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') }); host.cinema.ask({ do: 'add', clip: clip('b') }); go(1000);
    const broken = guest.player;
    broken.on.failed('No'); broken.on.failed('No');
    expect(guest.said).toEqual(['No']); expect(host.cinema.reel!.clip.id).toBe('a');
    const { rate } = broken; host.cinema.ask({ do: 'pause' }); go(1000); expect(broken.state).toBe('playing'); expect(broken.rate).toBe(rate);
    host.player.on.failed('No'); expect(host.said).toEqual(['No']); expect(guest.player.ref).toBe('ref-b');
    broken.on.failed('Late'); expect(guest.said).toEqual(['No']);
  });
  it('plays nothing in a house whose screen is off, and catches up when it goes on', () => {
    guest.cinema.setOn(false); host.cinema.ask({ do: 'add', clip: clip('a') }); go(8000);
    expect(guest.cinema.here).toBeNull(); expect(guest.cinema.reel!.clip.id).toBe('a');
    guest.cinema.setOn(true); expect(guest.player.at).toBeCloseTo(guest.cinema.at, 1); expect(guest.player.at).toBeGreaterThan(1);
  });
  it('gives a new player the loudness and the height chosen before it, and the one on now at once', () => {
    guest.cinema.setVolume(0.2); guest.cinema.setHeight(480); host.cinema.ask({ do: 'add', clip: clip('a') });
    expect([guest.player.volume, guest.player.height]).toEqual([0.2, 480]); expect([other.player.volume, other.player.height]).toEqual([1, 720]);
    guest.cinema.setVolume(0.7); guest.cinema.setHeight(1080); expect([guest.player.volume, guest.player.height]).toEqual([0.7, 1080]);
  });
});

describe('when the room changes hands', () => {
  it('goes on where it was under the new host, with what comes next', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') }); host.cinema.ask({ do: 'add', clip: clip('b') }); go(10_000);
    const at = guest.cinema.at, player = guest.player;
    room.seats.shift(); room.host = 1; guest.cinema.takeOver(0);
    expect(guest.cinema.reel!.clip.id).toBe('a'); expect(guest.cinema.next.map((c) => c.id)).toEqual(['b']);
    expect(guest.cinema.at).toBeCloseTo(at, 1); expect(guest.player).toBe(player);
    go(4000); expect(guest.cinema.at).toBeGreaterThan(at + 2);
    expect(guest.cinema.ask({ do: 'stop' })).toBe(true); expect(other.cinema.here).toBeNull();
  });
  it('keeps the moment when the new host\'s clock runs apart from the old one\'s', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') }); go(10_000);
    const { reel } = guest.cinema, at = guest.cinema.at;
    for (const skew of [2500, -2500]) {
      guest.skew = skew; guest.cinema.hear({ ...reel!, t: reel!.t + skew }, []); expect(guest.cinema.at).toBeCloseTo(at, 3);
      room.host = 1; guest.cinema.takeOver(skew); expect(guest.cinema.at).toBeCloseTo(at, 3);
      room.host = 0; guest.cinema.clear();
    }
  });
  it('keeps showing the clip to a host who has become a guest', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') }); go(3000);
    const player = host.player; room.host = 1; host.cinema.roster([0, 1, 2]);
    expect(host.cinema.reel!.clip.id).toBe('a'); expect(host.player).toBe(player);
    host.cinema.clear(); expect(host.cinema.reel).toBeNull(); expect(player.gone).toBe(true);
  });
  it('lets only the host stop it for somebody\'s shared screen', () => {
    host.cinema.ask({ do: 'add', clip: clip('a') });
    guest.cinema.giveWay(); expect(guest.cinema.reel).not.toBeNull();
    host.cinema.giveWay(); expect(guest.cinema.reel).toBeNull();
  });
});

describe('the subtitles of what is on', () => {
  const start = (tracks: string[] = [], pick = ''): void => {
    host.cinema.ask({ do: 'add', clip: clip('a') });
    for (const s of room.seats) { s.player.tracks = tracks.map((code) => ({ code, name: code })); s.player.pick = pick; }
    go(400);
  };
  it('are the ones a person chose before, or the same language under another name, or else the room\'s own', () => {
    guest.cinema.setSubtitles({ code: 'fr', size: 1 }); start(['en', 'fr~ab'], 'en');
    expect(guest.player.words).toEqual({ code: 'fr~ab', size: 1 }); expect(other.player.words).toEqual({ code: 'en', size: 0 });
    guest.cinema.setSubtitles({ code: '', size: 2 }, true); expect(guest.player.words).toEqual({ code: '', size: 2 });
  });
  it('come to everyone from whoever put the clip on, who are told of them', async () => {
    start();
    late.set('one', async () => ({ tracks: [added('fr')], pick: 'fr' }));
    host.cinema.ask({ do: 'words', id: 'a', ref: 'one' }); await settle(); go(400);
    for (const s of room.seats) { expect(s.player.added.map((t) => t.code)).toEqual(['fr']); expect(s.player.words!.code).toBe('fr'); }
    expect(guest.said).toEqual(['New subtitles were added']); expect(host.said).toEqual([]);
  });
  it('are asked for again when they do not come, but not for ever, nor once the clip has gone', async () => {
    let asked = 0; start(); late.set('one', async () => { asked++; throw new Error('gone'); });
    host.cinema.ask({ do: 'words', id: 'a', ref: 'one' }); await settle(); expect(asked).toBe(3);
    for (let i = 0; i < 8; i++) { go(3000); await settle(); } expect(asked).toBe(12);
    asked = 0; late.set('two', async () => { asked++; throw new Error('gone'); });
    host.cinema.ask({ do: 'words', id: 'a', ref: 'two' }); await settle(); host.cinema.ask({ do: 'stop' }); go(9000); await settle(); expect(asked).toBe(3);
  });
  it('that come late do not go on the clip after theirs', async () => {
    let come: (l: Late) => void = () => {}; start(); late.set('one', () => new Promise((r) => { come = r; }));
    host.cinema.ask({ do: 'words', id: 'a', ref: 'one' }); host.cinema.ask({ do: 'add', clip: clip('b') }); host.cinema.ask({ do: 'next' });
    come({ tracks: [added('fr')], pick: 'fr' }); await settle(); go(400);
    expect(room.seats.map((s) => s.player.added)).toEqual([[], [], []]);
  });
  it('from a person\'s own computer are theirs alone, and stay behind with the clip', () => {
    start(); guest.cinema.addOwn([added('ar')]);
    expect(guest.player.added.map((t) => t.code)).toEqual(['ar']); expect(other.player.added).toEqual([]);
    host.cinema.ask({ do: 'add', clip: clip('b') }); host.cinema.ask({ do: 'next' }); expect(guest.player.added).toEqual([]);
  });
  it('are moved in time for everyone by whoever put it on, for themselves by the others, and never too far', () => {
    start(['en'], 'en');
    host.cinema.setShift(1.5); go(400); expect(room.seats.map((s) => s.player.shift)).toEqual([1.5, 1.5, 1.5]);
    guest.cinema.setShift(-2); go(400); expect(room.seats.map((s) => s.player.shift)).toEqual([1.5, -2, 1.5]); expect(guest.asks).toEqual([]);
    guest.cinema.setShift(1e6); const most = guest.cinema.shift; guest.cinema.setShift(-1e6); expect(guest.cinema.shift).toBe(-most); expect(most).toBeLessThan(1000);
  });
});
