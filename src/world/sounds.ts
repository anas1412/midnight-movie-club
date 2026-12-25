import { smoothstep } from '../core/math';
import { ARCH, GROUND_FLOOR, HALL, UP } from './layout';

/**
 * What the house sounds like: the fire, the clock, the front door, the street after rain, and everybody's steps.
 * Each comes from where it is, through the walls and floors between, and gives way to a film.
 */

export type Zone = 'street' | 'hall' | 'bar' | 'cinema';
export type Ground = 'stone' | 'wood' | 'carpet';
/** Somewhere in the house; `y` is the height of the floor there. */
export interface Spot { x: number; y: number; z: number }
const ZONES: Zone[] = ['street', 'hall', 'bar', 'cinema'];

/** How much of a sound gets from one part of the house to another, and the highest pitch that gets there with it, in hertz. */
const THROUGH: Record<Zone, Partial<Record<Zone, [much: number, pitch: number]>>> = {
  // Behind shut windows the street is barely there.
  street: { hall: [0.05, 500], bar: [0.03, 400], cinema: [0.04, 700] },
  hall: { street: [0.1, 500], bar: [0.4, 3500], cinema: [0.3, 1400] },
  bar: { street: [0.05, 400], hall: [0.45, 3500], cinema: [0.1, 600] },
  cinema: { street: [0.07, 500], hall: [0.4, 1800], bar: [0.16, 700] },
};
const CLEAR = 16000;
/** The one part of the house a spot is in most. */
const mostly = (w: Record<Zone, number>): Zone => ZONES.reduce((a, b) => (w[b] > w[a] ? b : a));

/** Which parts of the house a spot is in, as shares that add up to 1: on the stairs it is some of the hall and some of the cinema. */
export function whereabouts(p: Spot): Record<Zone, number> {
  const w = { street: 0, hall: 0, bar: 0, cinema: 0 };
  if (p.z > GROUND_FLOOR.z1) { w.street = 1; return w; }
  const up = smoothstep(UP * 0.3, UP * 0.9, p.y), down = 1 - up;
  w.cinema = up;
  // Through the arch one room gives way to the other over a stride.
  const inHall = p.x < HALL.x0 ? 0 : Math.abs(p.x - ARCH.x) < ARCH.w / 2 ? smoothstep(HALL.z0 - 0.5, HALL.z0 + 0.5, p.z) : p.z > HALL.z0 ? 1 : 0;
  w.hall = down * inHall; w.bar = down * (1 - inHall);
  return w;
}

/** How a sound in `from` is heard at `ear`, before distance: how much of it, and up to what pitch. `door` is how far the front door is open. */
export function carried(from: Zone, ear: Record<Zone, number>, door: number): { much: number; pitch: number } {
  let much = 0, pitch = 0;
  for (const to of ZONES) {
    if (!ear[to]) continue;
    let [m, p] = to === from ? [1, CLEAR] : THROUGH[from][to]!;
    // The front door stands between the street and all the rest, and mostly the hall.
    if ((from === 'street') !== (to === 'street')) {
      const other = from === 'street' ? to : from, k = door * (other === 'hall' ? 1 : 0.3);
      m += (0.7 - m) * k; p += (9000 - p) * k;
    }
    much += m * ear[to]; pitch += p * ear[to];
  }
  return { much, pitch };
}

/** What is left of a sound `d` metres off. */
export const distant = (d: number): number => 1 / (1 + Math.max(0, d - 0.5) * 0.42);

/** Where the carpets lie: their middle and size. The stairs' own is all along them. */
export interface Rug { x: number; z: number; w: number; d: number; y: number }
/** What is underfoot at a spot. */
export function ground(p: Spot, rugs: readonly Rug[]): Ground {
  if (p.z > GROUND_FLOOR.z1) return 'stone';
  if (p.y > 0.05 && p.y < UP - 0.05) return 'carpet';
  return rugs.some((r) => Math.abs(p.y - r.y) < 0.1 && Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2) ? 'carpet' : 'wood';
}

/** How often the clock strikes as the time goes from `was` to `now`: the hour, once, as it comes; never for time that was skipped. */
export function strikes(was: Date | null, now: Date): number {
  if (!was || now.getHours() === was.getHours() || now.getTime() - was.getTime() > 5000 || now < was) return 0;
  return now.getHours() % 12 || 12;
}

/** The pendulum's ends: it swings one way and back in two seconds (props/comforts.ts), and ticks at each end. */
export const beatOf = (seconds: number): number => Math.floor(seconds - 0.5);

/** Every recording, by its file's name. All are in the public domain (CC0, from freesound.org): see src/assets/sounds/SOURCES.md. */
const FILES = Object.entries(import.meta.glob<string>('../assets/sounds/*.mp3', { query: '?url&no-inline', import: 'default', eager: true })).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url] as const);
/** How loud each is. */
const LEVEL = { fire: 0.5, clock: 0.4, strike: 0.3, wood: 0.3, carpet: 0.45, stone: 0.35, door: 0.5, sofa: 0.45, street: 0.6, clap: 0.4 };
/** How much of each a film leaves. */
const DURING = { fire: 0.5, street: 0.5, clock: 0.3, strike: 0, door: 0.6, steps: 0.5, sofa: 0.5, clap: 1 };
/** Everything together, for a slider at 70%; and seconds a change takes to come through. */
const ALL = 2, EASE = 0.09;
/** Seconds from one stroke of the hour to the next. */
const STROKE = 1.65;

/** Someone listening: where their ears are, which way is their right, and what else there is to hear. */
export interface Listener { at: Spot; right: { x: number; z: number }; door: number; film: number }

/** The way a sound leaves by: how dull, how loud, and from which side. */
interface Way { into: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }

export const HEARTH_AT: Spot = { x: GROUND_FLOOR.x0 + 0.3, y: 0, z: -2.87 };
export const CLOCK_AT: Spot = { x: 3.92, y: 0, z: HALL.z0 + 0.2 };
const DOOR_AT: Spot = { x: 0, y: 0, z: GROUND_FLOOR.z1 - 0.05 };

export class HouseSounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wet!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  /** What never stops, the fire and the street: these alone are kept up as the listener moves. All else is over in a moment. */
  private always: Record<'fire' | 'street', Way> | null = null;
  /** What each dial was last turned to. */
  private set = new Map<AudioParam, number>();
  /** Strokes of the hour still to come, and when the next one does. */
  private toStrike = 0;
  private strikeAt = 0;
  private ear: Listener = { at: { x: 0, y: 0, z: 5 }, right: { x: 1, z: 0 }, door: 0, film: 0 };
  private zones = whereabouts(this.ear.at);
  private loud = 0;
  private beat = NaN;
  private told: Date | null = null;
  private doorWas = 0;
  private last = new Map<string, number>();
  private files: Promise<Map<string, ArrayBuffer>> | null = null;

  constructor(private rugs: readonly Rug[]) {}

  /** Fetches the sounds, all of them small, once the page has nothing better to do. One that fails is simply not heard. */
  fetch(): void {
    this.files ??= Promise.all(FILES.map(async ([n, url]) => {
      try { const r = await fetch(url); return r.ok ? ([n, await r.arrayBuffer()] as const) : null; } catch { return null; }
    })).then((all) => new Map(all.filter((f) => f !== null)));
  }

  /** Starts it. Browsers allow sound only from a click or a key press, so this is called from those; called again, it wakes what was put to sleep. */
  arm(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    // Nothing gets louder than it should however many walk about at once.
    const limit = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 8 });
    this.out = new GainNode(ctx, { gain: 0 });
    this.out.connect(limit).connect(ctx.destination);
    // The rooms' own echo: noise dying away in under half a second.
    const n = Math.floor(ctx.sampleRate * 0.45), echo = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    this.wet = new GainNode(ctx, { gain: 0 });
    this.wet.connect(new ConvolverNode(ctx, { buffer: echo })).connect(this.out);
    this.always = { fire: this.way(), street: this.way() };
    // Away in another tab nobody is in the house to hear it.
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
    this.fetch();
    void this.files!.then(async (files) => {
      await Promise.all([...files].map(async ([name, data]) => { try { this.buffers.set(name, await ctx.decodeAudioData(data)); } catch { /* not heard */ } }));
      this.files = null;
      this.loop('fire', this.always!.fire);
      this.loop('gutters', this.always!.street);
    });
  }

  /** How loud the house is, 0 to 1, as its slider stands. */
  setVolume(v: number): void { this.loud = v; }

  private way(): Way {
    const ctx = this.ctx!, into = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: CLEAR }), gain = new GainNode(ctx, { gain: 0 }), pan = new StereoPannerNode(ctx);
    into.connect(gain).connect(pan);
    pan.connect(this.out); pan.connect(this.wet);
    return { into, gain, pan };
  }

  /** How a sound at `at` reaches the listener: how loud, how dull, and from which side. */
  private heard(at: Spot, zone: Zone): { gain: number; pitch: number; pan: number } {
    const { at: me, right, door } = this.ear, dx = at.x - me.x, dy = at.y - me.y, dz = at.z - me.z, d = Math.hypot(dx, dy, dz), c = carried(zone, this.zones, door);
    return { gain: c.much * distant(d), pitch: c.pitch, pan: ((dx * right.x + dz * right.z) / Math.max(d, 0.8)) * 0.7 };
  }

  /** Turns a dial to `to`, smoothly; left alone while it is there already, so that nothing piles up in it. */
  private turn(dial: AudioParam, to: number): void {
    const was = this.set.get(dial);
    if (was !== undefined && Math.abs(was - to) <= Math.max(1e-4, Math.abs(was) * 0.01)) return;
    this.set.set(dial, to);
    dial.setTargetAtTime(to, this.ctx!.currentTime, EASE);
  }

  private loop(name: string, p: Way): void {
    const buffer = this.buffers.get(name);
    if (!buffer) return;
    const b = new AudioBufferSourceNode(this.ctx!, { buffer, loop: true });
    b.connect(p.into);
    b.start();
  }

  /** A sound heard once, from anywhere in the house; nothing at all for one too faint to hear. */
  private at(name: string, spot: Spot, level: number, during: number, rate = 1, zone = mostly(whereabouts(spot))): void {
    const buffer = this.buffers.get(name);
    if (!this.awake || !buffer) return;
    const h = this.heard(spot, zone), gain = h.gain * level * (1 - this.ear.film * (1 - during));
    if (gain * this.out.gain.value < 0.004) return;
    const p = this.way(), b = new AudioBufferSourceNode(this.ctx!, { buffer, playbackRate: rate });
    p.into.frequency.value = h.pitch; p.gain.gain.value = gain; p.pan.pan.value = h.pan;
    b.connect(p.into);
    b.onended = () => p.pan.disconnect();
    b.start();
  }

  private get awake(): boolean { return this.ctx?.state === 'running'; }

  /** One of the `of` recordings of `kind`, never the same twice running. */
  private one(kind: string, of: number): string {
    const last = this.last.get(kind) ?? of;
    let n = 1 + Math.floor(Math.random() * (of - 1));
    if (n >= last) n++;
    this.last.set(kind, n);
    return kind + n;
  }

  /** A foot comes down at `spot`. `hard` is 1 for a walk, more for a run or a landing. */
  step(spot: Spot, hard = 1): void {
    const on = ground(spot, this.rugs);
    this.at(this.one(on, 6), spot, LEVEL[on] * hard * (0.8 + Math.random() * 0.35), DURING.steps, 0.95 + Math.random() * 0.1);
  }

  /** Gloved hands meet at `spot`. */
  clap(spot: Spot): void {
    this.at(this.one('clap', 4), spot, LEVEL.clap * (0.75 + Math.random() * 0.35), DURING.clap, 0.94 + Math.random() * 0.12);
  }

  /** Somebody sits down on leather at `spot`, or gets up from it. */
  sofa(spot: Spot, down: boolean): void {
    this.at('sofa', spot, LEVEL.sofa * (down ? 1 : 0.6), DURING.sofa, down ? 1 : 1.12);
  }

  /** Once a frame. `seconds` is the clock its pendulum swings by, and `now` the time on its face. */
  update(ear: Listener, seconds: number, now: Date): void {
    this.ear = ear;
    this.zones = whereabouts(ear.at);
    const strike = strikes(this.told, now), beat = beatOf(seconds), ticks = beat === this.beat + 1, opens = this.doorWas === 0 && ear.door > 0, shuts = this.doorWas > 0 && ear.door === 0;
    this.told = now; this.beat = beat; this.doorWas = ear.door;
    if (!this.always || !this.awake) return;
    const { fire, street } = this.always, { film } = ear;
    this.turn(this.out.gain, ALL * (this.loud / 0.7) ** 2);
    this.turn(this.wet.gain, 0.1 * (1 - this.zones.street));
    const f = this.heard(HEARTH_AT, 'bar');
    this.turn(fire.gain.gain, f.gain * LEVEL.fire * (1 - film * (1 - DURING.fire)));
    this.turn(fire.into.frequency, f.pitch);
    this.turn(fire.pan.pan, f.pan);
    // The street is all along the house, and no nearer from one end of a room than from the other.
    const s = carried('street', this.zones, ear.door);
    this.turn(street.gain.gain, s.much * LEVEL.street * (1 - film * (1 - DURING.street)));
    this.turn(street.into.frequency, s.pitch);
    if (ticks) this.at(beat % 2 ? 'tick' : 'tock', CLOCK_AT, LEVEL.clock, DURING.clock);
    // The door is as much the street's as the hall's: heard as well from either side of it.
    if (opens || shuts) this.at(opens ? 'door-open' : 'door-shut', DOOR_AT, LEVEL.door, DURING.door, 1, this.zones.street > 0.5 ? 'street' : 'hall');
    if (strike) { this.toStrike = strike; this.strikeAt = seconds; }
    if (this.toStrike && seconds >= this.strikeAt) { this.at('strike', CLOCK_AT, LEVEL.strike, DURING.strike); this.toStrike--; this.strikeAt += STROKE; }
  }
}
