import { fetchLate, languageIn, type Added, type Late } from '../film/late';
import { FURTHEST, type Ask, type Clip, type Reel } from '../net/protocol';
import { Follower } from './follow';
import { FilmPlayer } from './film';
import { FilePlayer, TubePlayer, type Height, type Player, type PlayerEvents, type Subtitles } from './player';
import { holderOf, may, placeOf, Programme } from './programme';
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
  /** The clip `own` and `moved` belong to. */
  private addedTo = '';
  private volume = 1;
  private subtitles: Subtitles = { code: '', size: 0 };
  /** The clip the person here has chosen subtitles for themselves. */
  private chose = '';
  private worn = '';
  /** Subtitles added for everyone since the clip started, where they came from, and those the person here added for themselves. */
  private late: Late = { tracks: [], pick: '' };
  private lateFrom = '';
  private own: Added[] = [];
  /** Sets of subtitles moved in time here, by code, in seconds. */
  private moved = new Map<string, number>();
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
  /** Whether the person here has the remote: they may pause, skip and change the speed. */
  get mine(): boolean { return this.may('pause'); }
  /** Whether the person here may do this to what is on. */
  may(ask: Ask['do']): boolean { return may(this.reel, this.house.me(), this.house.host(), this.house.everyone(), ask); }
  /** The guest who has the remote, or -1 with nothing on. */
  get holder(): number { return this.reel ? holderOf(this.reel, this.house.host(), this.house.everyone()) : -1; }
  /** How far in the room is, in seconds. */
  get at(): number { return this.reel ? placeOf(this.reel, this.house.now()) : 0; }

  /** The person here wants something done. Answers false when it is known at once that they may not. */
  ask(ask: Ask): boolean {
    if (this.house.master()) return this.programme.ask(this.house.me(), this.house.host(), this.house.locked(), ask, this.house.now());
    if (ask.do === 'add' ? this.house.locked() : ask.do !== 'drop' && !this.may(ask.do)) return false;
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
  roster(everyone: number[]): void {
    if (this.house.master()) { this.programme.present(everyone, this.house.now()); return; }
    // It was this browser's to run until now: what was on goes on, until the new host has the say.
    const { reel, next } = this.programme;
    if (!reel && !next.length) return;
    this.told = { reel, next };
    this.programme.adopt(null, [], 0);
  }
  swapped(from: number, to: number): void { if (this.house.master()) this.programme.rename(from, to); }
  /** Someone's own screen takes the place of what is on, whoever put it on. */
  giveWay(): void { if (this.house.master()) this.programme.stop(); }
  /** Out of the house: nothing is on any more, and nobody is told. */
  clear(): void { this.told = { reel: null, next: [] }; this.programme.adopt(null, [], 0); this.changed(); }

  // How it is shown here.

  /** Whether the film may be played here at all: not from the street. */
  setOn(on: boolean): void { if (on !== this.on) { this.on = on; this.changed(); } }
  setVolume(volume: number): void { this.volume = volume; this.player?.setVolume(volume); }
  /** Subtitles the person here has added, on at once. For everyone else to have them, see `lend`. */
  addOwn(tracks: Added[]): void {
    this.own.push(...tracks);
    this.hand();
  }
  /** Counts `tracks` among those everyone has, and answers with all of them. */
  lend(tracks: Added[]): Late { return (this.late = { tracks: [...this.late.tracks, ...tracks], pick: tracks.at(-1)?.code ?? this.late.pick }); }
  /** How many seconds later than written the subtitles on now are shown. */
  get shift(): number { const { code } = this.words; return this.moved.get(code) ?? this.reel?.shifts.find(([c]) => c === code)?.[1] ?? 0; }
  /** Moves the subtitles on now: for everyone, by whoever put the clip on, and otherwise for the person here. */
  setShift(seconds: number): void {
    const { code } = this.words, by = Math.max(-FURTHEST, Math.min(FURTHEST, seconds));
    if (!code || !this.reel) return;
    this.moved.set(code, by);
    this.player?.setShift(by);
    if (this.may('shift')) this.ask({ do: 'shift', id: this.reel.clip.id, code, by });
  }
  /** Gives the player all that was added, each set once. */
  private hand(): void {
    const { tracks } = this.late;
    this.player?.setAdded([...tracks, ...this.own.filter((t) => !tracks.some((l) => l.code === t.code))]);
    this.dress();
  }
  /** Brings in the subtitles somebody has added for everyone. */
  private bring(id: string, ref: string, fresh: boolean, again = 3): void {
    this.lateFrom = ref;
    if (!ref) return;
    void fetchLate(ref).then((late) => {
      if (this.playing !== id || this.lateFrom !== ref) return;
      this.late = late;
      this.hand();
      if (fresh && !this.may('words')) this.house.say('New subtitles were added');
    }, () => { window.setTimeout(() => { if (again && this.playing === id && this.lateFrom === ref) this.bring(id, ref, fresh, again - 1); }, 3000); });
  }
  /** `chosen`: the person here picked them just now, rather than some time before. */
  setSubtitles(s: Subtitles, chosen = false): void { this.subtitles = s; if (chosen) this.chose = this.playing; this.dress(); }
  /**
   * The subtitles on now: those the person has chosen for this clip, or else those in the language they chose before,
   * the ones added last first, or else those that whoever put it on chose for everyone.
   */
  get words(): Subtitles {
    const p = this.player, own = this.subtitles, language = languageIn(own.code), added = this.late.pick;
    if (!p || this.chose === this.playing) return own;
    if (added && languageIn(added) === language) return { code: added, size: own.size };
    if (p.tracks.some((t) => t.code === own.code)) return own;
    const same = language && p.tracks.find((t) => languageIn(t.code) === language);
    return { code: same ? same.code : added || p.pick || own.code, size: own.size };
  }
  private dress(): void {
    const s = this.words, now = JSON.stringify([this.playing, s, this.shift]);
    if (now === this.worn) return;
    this.worn = now;
    this.player?.setSubtitles(s);
    this.player?.setShift(this.shift);
  }
  setHeight(h: Height): void { this.height = h; this.player?.setHeight(h); }

  private changed(): void {
    const reel = this.on ? this.reel : null, id = reel?.clip.id ?? '';
    const started = id !== this.playing;
    if (started) {
      this.player?.dispose();
      this.player = this.follower = null;
      this.playing = id;
      this.late = { tracks: [], pick: '' }; this.lateFrom = '';
      // What was added or moved belongs to the clip it was added to, not to a moment without one.
      if (id && id !== this.addedTo) { this.addedTo = id; this.own = []; this.moved.clear(); }
      if (reel) this.load(reel);
      this.stage.show(this.player);
    }
    if (reel && reel.words !== this.lateFrom) this.bring(id, reel.words, !started);
    this.house.changed();
  }

  private load({ clip }: Reel): void {
    const p = this.player = playerFor(clip, Math.max(0, this.at), {
      ended: () => { if (this.house.master()) this.programme.ended(clip.id, this.house.now()); },
      failed: (why) => this.failed(clip, why),
    });
    p.setHeight(this.height); p.setVolume(this.volume); this.hand();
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
