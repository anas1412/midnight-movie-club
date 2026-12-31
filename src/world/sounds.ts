import { smoothstep } from '../core/math';
import { NOISES, noise, type Noise } from '../play/noises';
import { madeFrom, string } from '../play/piano';
import { ARCH, CLOCK, GROUND_FLOOR, HALL, UP } from './layout';

export type Zone = 'street' | 'hall' | 'bar' | 'cinema';
export interface Spot { x: number; y: number; z: number }
const ZONES: Zone[] = ['street', 'hall', 'bar', 'cinema'];

const THROUGH: Record<Zone, Partial<Record<Zone, [much: number, pitch: number]>>> = {
  street: { hall: [0.05, 500], bar: [0.03, 400], cinema: [0.04, 700] },
  hall: { street: [0, 500], bar: [0.4, 3500], cinema: [0.3, 1400] },
  bar: { street: [0, 400], hall: [0.45, 3500], cinema: [0.1, 600] },
  cinema: { street: [0, 500], hall: [0.4, 1800], bar: [0.16, 700] },
};
const CLEAR = 16000;
const mostly = (w: Record<Zone, number>): Zone => ZONES.reduce((a, b) => (w[b] > w[a] ? b : a));

export function whereabouts(p: Spot): Record<Zone, number> {
  const w = { street: 0, hall: 0, bar: 0, cinema: 0 };
  if (p.z > GROUND_FLOOR.z1) { w.street = 1; return w; }
  const up = smoothstep(UP * 0.3, UP * 0.9, p.y), down = 1 - up;
  w.cinema = up;
  const inHall = p.x < HALL.x0 ? 0 : Math.abs(p.x - ARCH.x) < ARCH.w / 2 ? smoothstep(HALL.z0 - 0.5, HALL.z0 + 0.5, p.z) : p.z > HALL.z0 ? 1 : 0;
  w.hall = down * inHall; w.bar = down * (1 - inHall);
  return w;
}

export function carried(from: Zone, ear: Record<Zone, number>, door: number): { much: number; pitch: number } {
  let much = 0, pitch = 0;
  for (const to of ZONES) {
    if (!ear[to]) continue;
    let [m, p] = to === from ? [1, CLEAR] : THROUGH[from][to]!;
    if ((from === 'street') !== (to === 'street')) {
      const other = from === 'street' ? to : from, k = door * (other === 'hall' ? 1 : 0.3);
      m += (0.7 - m) * k; p += (9000 - p) * k;
    }
    much += m * ear[to]; pitch += p * ear[to];
  }
  return { much, pitch };
}

export const distant = (d: number): number => 1 / (1 + Math.max(0, d - 0.5) * 0.42);

export function strikes(was: Date | null, now: Date): number {
  if (!was || now.getHours() === was.getHours() || now.getTime() - was.getTime() > 5000 || now < was) return 0;
  return now.getHours() % 12 || 12;
}

export const beatOf = (seconds: number): number => Math.floor(seconds - 0.5);

export const callOf = (who: string): string => `call-${who.toLowerCase()}`;
export const FILES = Object.entries(import.meta.glob<string>('../assets/sounds/*.mp3', { query: '?url&no-inline', import: 'default', eager: true })).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url] as const);
const STRINGS = Object.entries(import.meta.glob<string>('../assets/sounds/piano/*.mp3', { query: '?url&no-inline', import: 'default', eager: true })).map(([path, url]) => [Number(path.slice(path.lastIndexOf('/') + 1, -4)), url] as const);
export const RECORDINGS = STRINGS.map(([n]) => n);
export const brightness = (hard: number): number => 1500 + 16000 * hard ** 1.6;
export type Taken = 'chips' | 'fret' | 'diamond' | 'settle' | 'pull' | 'stop' | 'coin' | 'pay' | 'flakes' | 'chain';
export const takesOf = (kind: string): number => FILES.filter(([name]) => name.startsWith(kind) && /^\d+$/.test(name.slice(kind.length))).length;
const LEVEL = { clock: 0.4, strike: 0.3, door: 0.5, clap: 0.4, call: 0.9, piano: 0.9, small: 0.5 };
const DURING = { clock: 0.3, strike: 0, door: 0.6, clap: 1, call: 1, piano: 0.5, small: 0.5 };
const ALL = 0.4;
const STROKE = 1.65;

export interface Listener { at: Spot; right: { x: number; z: number }; door: number; film: number }

interface Way { into: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }

export const CLOCK_AT: Spot = { x: CLOCK.x, y: 0, z: CLOCK.z - 0.2 };
const DOOR_AT: Spot = { x: 0, y: 0, z: GROUND_FLOOR.z1 - 0.05 };

export class HouseSounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wet!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private calls = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();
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

  fetch(): void {
    this.files ??= Promise.all(FILES.map(async ([n, url]) => {
      try { const r = await fetch(url); return r.ok ? ([n, await r.arrayBuffer()] as const) : null; } catch { return null; }
    })).then((all) => new Map(all.filter((f) => f !== null)));
  }

  arm(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    const limit = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 8 });
    this.out = new GainNode(ctx, { gain: 0 });
    this.out.connect(limit).connect(ctx.destination);
    const n = Math.floor(ctx.sampleRate * 0.45), echo = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    this.wet = new GainNode(ctx, { gain: 0 });
    this.wet.connect(new ConvolverNode(ctx, { buffer: echo })).connect(this.out);
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
    this.fetch();
    void this.files!.then(async (files) => {
      await Promise.all([...files].map(async ([name, data]) => { try { this.buffers.set(name, await ctx.decodeAudioData(data)); } catch {} }));
      this.files = null;
    });
  }

  setVolume(v: number): void { this.loud = v; }

  private way(): Way {
    const ctx = this.ctx!, into = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: CLEAR }), gain = new GainNode(ctx, { gain: 0 }), pan = new StereoPannerNode(ctx);
    into.connect(gain).connect(pan);
    pan.connect(this.out); pan.connect(this.wet);
    return { into, gain, pan };
  }

  private heard(at: Spot, zone: Zone): { gain: number; pitch: number; pan: number } {
    const { at: me, right, door } = this.ear, dx = at.x - me.x, dy = at.y - me.y, dz = at.z - me.z, d = Math.hypot(dx, dy, dz), c = carried(zone, this.zones, door);
    return { gain: c.much * distant(d), pitch: c.pitch, pan: ((dx * right.x + dz * right.z) / Math.max(d, 0.8)) * 0.7 };
  }

  private at(name: string, spot: Spot, level: number, during: number, rate = 1, late = 0, bright = CLEAR): { source: AudioBufferSourceNode; gain: GainNode } | null {
    const buffer = this.buffers.get(name);
    if (!this.awake || !buffer) return null;
    const h = this.heard(spot, mostly(whereabouts(spot))), gain = h.gain * level * (1 - this.ear.film * (1 - during));
    if (gain < 0.002) return null;
    const p = this.way(), b = new AudioBufferSourceNode(this.ctx!, { buffer, playbackRate: rate });
    p.into.frequency.value = Math.min(h.pitch, bright); p.gain.gain.value = gain; p.pan.pan.value = h.pan;
    b.connect(p.into);
    b.onended = () => p.pan.disconnect();
    b.start(late && this.ctx!.currentTime + late);
    return { source: b, gain: p.gain };
  }

  private get awake(): boolean { return this.ctx?.state === 'running'; }

  private one(kind: string, of: number): string {
    const last = this.last.get(kind) ?? of;
    let n = 1 + Math.floor(Math.random() * (of - 1));
    if (n >= last) n++;
    this.last.set(kind, n);
    return kind + n;
  }

  clap(spot: Spot): void {
    this.at(this.one('clap', 4), spot, LEVEL.clap * (0.75 + Math.random() * 0.35), DURING.clap, 0.94 + Math.random() * 0.12);
  }

  laugh(who: string, spot: Spot): void {
    this.hush(who);
    const call = this.at(callOf(who), spot, LEVEL.call, DURING.call, 0.97 + Math.random() * 0.06);
    if (call) this.calls.set(who, call);
  }

  hush(who: string): void {
    const call = this.calls.get(who);
    if (!call) return;
    this.calls.delete(who);
    const t = this.ctx!.currentTime;
    call.gain.gain.setTargetAtTime(0, t, 0.06);
    call.source.stop(t + 0.4);
  }

  private give(name: string, make: (rate: number) => Float32Array<ArrayBuffer>): void {
    if (!this.ctx || this.buffers.has(name)) return;
    const data = make(this.ctx.sampleRate), b = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    b.copyToChannel(data, 0);
    this.buffers.set(name, b);
  }

  noise(kind: Noise | Taken, spot: Spot, level: number): void {
    const rate = 0.95 + Math.random() * 0.1, many = takesOf(kind);
    if (many) { this.at(this.one(kind, many), spot, LEVEL.small * level, DURING.small, rate); return; }
    this.give(kind, (r) => noise(kind as Noise, r));
    this.at(kind, spot, LEVEL.small * level, DURING.small, rate);
  }
  private running = new Map<string, { source: AudioBufferSourceNode; way: Way }>();
  run(name: string, spot: Spot, level: number, from: number, on: boolean, who = name): void {
    const now = this.running.get(who), t = this.ctx?.currentTime ?? 0;
    if (!on) {
      if (!now) return;
      this.running.delete(who);
      now.way.gain.gain.setTargetAtTime(0, t, 0.06); now.source.stop(t + 0.5);
      return;
    }
    const buffer = this.buffers.get(name);
    if (!this.awake || !buffer) return;
    const h = this.heard(spot, mostly(whereabouts(spot))), gain = h.gain * LEVEL.small * level * (1 - this.ear.film * (1 - DURING.small));
    let it = now;
    if (!it) {
      const way = this.way(), source = new AudioBufferSourceNode(this.ctx!, { buffer });
      source.connect(way.into); source.onended = () => way.pan.disconnect(); source.start(0, Math.min(from, buffer.duration));
      way.gain.gain.value = gain;
      this.running.set(who, (it = { source, way }));
    }
    it.way.gain.gain.setTargetAtTime(gain, t, 0.03); it.way.into.frequency.value = h.pitch; it.way.pan.pan.value = h.pan;
  }
  static readonly noises = NOISES;

  private opened = false;
  openPiano(): void {
    if (this.opened || !this.ctx) return;
    this.opened = true;
    const ctx = this.ctx;
    for (const [n, url] of STRINGS) void fetch(url).then(async (r) => { if (r.ok) this.buffers.set(`piano${n}`, await ctx.decodeAudioData(await r.arrayBuffer())); }).catch(() => {});
  }

  note(n: number, hard: number, spot: Spot, late = 0): { off(late?: number): void } | null {
    this.openPiano();
    const made = madeFrom(n), real = this.buffers.has(`piano${made}`);
    if (!real) this.give(`string${made}`, (rate) => string(made, rate));
    const s = this.at(`${real ? 'piano' : 'string'}${made}`, spot, LEVEL.piano * hard ** 1.1, DURING.piano, 2 ** ((n - made) / 12), late, brightness(hard));
    return s && { off: (after = 0) => { const t = this.ctx!.currentTime + after; s.gain.gain.setTargetAtTime(0, t, 0.11); s.source.stop(t + 0.8); } };
  }

  update(ear: Listener, seconds: number, now: Date): void {
    this.ear = ear;
    this.zones = whereabouts(ear.at);
    const strike = strikes(this.told, now), beat = beatOf(seconds), ticks = beat === this.beat + 1, shuts = this.doorWas > 0 && ear.door === 0;
    this.told = now; this.beat = beat; this.doorWas = ear.door;
    if (!this.awake) return;
    const all = Math.fround(this.zones.street ? 0 : ALL * (this.loud / 0.7) ** 2), echo = Math.fround(0.1 * (1 - this.zones.street));
    if (this.out.gain.value !== all) this.out.gain.value = all;
    if (this.wet.gain.value !== echo) this.wet.gain.value = echo;
    if (ticks) this.at(beat % 2 ? 'tick' : 'tock', CLOCK_AT, LEVEL.clock, DURING.clock);
    if (shuts) this.at('door-shut', DOOR_AT, LEVEL.door, DURING.door);
    if (strike) { this.toStrike = strike; this.strikeAt = seconds; }
    if (this.toStrike && seconds >= this.strikeAt) { this.at('strike', CLOCK_AT, LEVEL.strike, DURING.strike); this.toStrike--; this.strikeAt += STROKE; }
  }
}
