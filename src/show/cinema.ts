import type { Ask, Clip, Reel } from '../net/protocol';
import { Follower } from './follow';
import { FilmPlayer } from './film';
import { FilePlayer, TubePlayer, type Height, type Player, type PlayerEvents, type Subtitles } from './player';
import { mayRun, placeOf, Programme } from './programme';
import type { Stage } from './stage';

export interface House {
  /** The room's time, in milliseconds. */
  now(): number;
  /** Whether this browser decides what is on: the host's, or somebody's alone in the house. */
  master(): boolean;
  /** The guest played here, and the host's. */
  me(): number;
  host(): number;
  locked(): boolean;
  everyone(): number[];
  /** To the host. */
  askHost(ask: Ask): void;
  tellCue(mark: number, ok: boolean): void;
  /** To the room. */
  tellReel(reel: Reel | null, next: Clip[]): void;
  /** What is on, or what comes next, has changed. */
  changed(): void;
  say(text: string): void;
}

const playerFor = (clip: Clip, at: number, on: PlayerEvents): Player => {
  if (clip.kind === 'youtube') return new TubePlayer(clip.ref, at, on);
  const p = clip.kind === 'film' ? new FilmPlayer(clip.ref, on) : new FilePlayer(clip.ref, on);
  p.reload(at);
  return p;
};

/** The big screen when every browser plays the film for itself: what is on, who may run it, and this browser's own player, kept with the room. */
export class Cinema {
  private readonly programme: Programme;
  /** Guest side: what the host last said. */
  private told: { reel: Reel | null; next: Clip[] } = { reel: null, next: [] };
  private player: Player | null = null;
  private follower: Follower | null = null;
  private playing = '';
  private volume = 1;
  private subtitles: Subtitles = { code: '', size: 0 };
  /** The clip the person here has chosen subtitles for themselves. */
  private chose = '';
  private worn = '';
  private height: Height = 720;
  private on = false;
  /** The clip that would not play here. */
  private broken = '';

  constructor(private house: House, private stage: Stage) {
    this.programme = new Programme(() => { this.house.tellReel(this.programme.reel, this.programme.next); this.changed(); }, () => this.house.everyone());
    setInterval(() => this.tick(), 200);
  }

  get reel(): Reel | null { return this.house.master() ? this.programme.reel : this.told.reel; }
  get next(): readonly Clip[] { return this.house.master() ? this.programme.next : this.told.next; }
  /** This browser's own player, for what only it knows: the subtitles there are, the height of the picture. */
  get here(): Player | null { return this.player; }
  /** Whether the person here may pause, skip and stop. */
  get mine(): boolean { return mayRun(this.reel, this.house.me(), this.house.host()); }
  /** How far in the room is, in seconds. */
  get at(): number { return this.reel ? placeOf(this.reel, this.house.now()) : 0; }

  /** The person here wants something done. Answers false when it is known at once that they may not. */
  ask(ask: Ask): boolean {
    if (this.house.master()) return this.programme.ask(this.house.me(), this.house.host(), this.house.locked(), ask, this.house.now());
    if (ask.do === 'add' ? this.house.locked() : ask.do !== 'drop' && !this.mine) return false;
    this.house.askHost(ask);
    return true;
  }

  // What the session brings.

  asked(by: number, ask: Ask): void { this.programme.ask(by, this.house.host(), this.house.locked(), ask, this.house.now()); }
  cued(by: number, mark: number, ok: boolean): void { this.programme.cue(by, mark, ok, this.house.now()); }
  hear(reel: Reel | null, next: Clip[]): void {
    this.told = { reel, next };
    // What this browser had on before it came in is over.
    this.programme.adopt(null, [], 0);
    this.changed();
  }
  /** The room's time is this browser's own from now on: it was reckoned `ahead` milliseconds ahead of it. What was on goes on, run from here. */
  takeOver(ahead: number): void {
    const { reel, next } = this.told;
    this.told = { reel: null, next: [] };
    if (reel) this.programme.adopt({ ...reel, t: reel.t - ahead }, next, performance.now());
    this.changed();
  }
  roster(everyone: number[]): void { if (this.house.master()) this.programme.present(everyone, this.house.now()); }
  swapped(from: number, to: number): void { if (this.house.master()) this.programme.rename(from, to); }
  /** Someone's own screen takes the place of what is on, whoever put it on. */
  giveWay(): void { if (this.house.master()) this.programme.stop(); }
  /** Out of the house: nothing is on any more, and nobody is told. */
  clear(): void { this.told = { reel: null, next: [] }; this.programme.adopt(null, [], 0); this.changed(); }

  // How it is shown here.

  /** Whether the film may be played here at all: not from the street. */
  setOn(on: boolean): void { if (on !== this.on) { this.on = on; this.changed(); } }
  setVolume(volume: number): void { this.volume = volume; this.player?.setVolume(volume); }
  /** `chosen`: the person here picked them just now, rather than some time before. */
  setSubtitles(s: Subtitles, chosen = false): void { this.subtitles = s; if (chosen) this.chose = this.playing; this.dress(); }
  /** The subtitles on now: the person's own, or, where what is on has none of theirs, those that whoever put it on chose for everyone. */
  get words(): Subtitles {
    const p = this.player, own = this.subtitles;
    if (!p?.pick || this.chose === this.playing || p.tracks.some((t) => t.code === own.code)) return own;
    return { code: p.pick, size: own.size };
  }
  private dress(): void {
    const s = this.words, now = JSON.stringify([this.playing, s]);
    if (now === this.worn) return;
    this.worn = now;
    this.player?.setSubtitles(s);
  }
  setHeight(h: Height): void { this.height = h; this.player?.setHeight(h); }

  private changed(): void {
    const reel = this.on ? this.reel : null, id = reel?.clip.id ?? '';
    if (id !== this.playing) {
      this.player?.dispose();
      this.player = this.follower = null;
      this.playing = id;
      if (reel) this.load(reel);
      this.stage.show(this.player);
    }
    this.house.changed();
  }

  private load({ clip }: Reel): void {
    const p = this.player = playerFor(clip, Math.max(0, this.at), {
      ended: () => { if (this.house.master()) this.programme.over(clip.id, this.house.now()); },
      failed: (why) => this.failed(clip, why),
    });
    p.setHeight(this.height); p.setVolume(this.volume); this.dress();
    this.follower = new Follower(p, (mark, ok) => { if (this.house.master()) this.programme.cue(this.house.me(), mark, ok, this.house.now()); else this.house.tellCue(mark, ok); });
  }

  private failed(clip: Clip, why: string): void {
    if (this.playing !== clip.id || this.broken === clip.id) return;
    this.broken = clip.id;
    this.house.say(why);
    // What the host cannot play is taken to be playable by nobody.
    if (this.house.master()) this.programme.over(clip.id, this.house.now());
  }

  private tick(): void {
    const now = this.house.now();
    if (this.house.master()) this.programme.tick(now);
    const reel = this.reel, p = this.player;
    if (!reel || !p || this.playing !== reel.clip.id || this.broken === reel.clip.id) return;
    if (this.house.master()) this.programme.learn(reel.clip.id, { title: p.title, long: p.long, live: p.live, ready: p.ready }, now);
    this.dress();
    this.follower!.tick(performance.now(), { at: placeOf(reel, now), running: !reel.paused && !reel.hold, rate: reel.rate, live: reel.live, mark: reel.mark });
  }
}
