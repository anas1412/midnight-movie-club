import type { Clip } from '../net/protocol';
import { tidyTitle } from './clip';

/** Subtitles a clip comes with. */
export interface Track { code: string; name: string }
export type PlayerState = 'loading' | 'playing' | 'paused' | 'ended';
/** How a person wants their subtitles: a language or '' for none, and a size from -1 (small) to 2. */
export interface Subtitles { code: string; size: number }
/** Heights of the picture that can be asked of YouTube. It goes by the size of its player. */
export const HEIGHTS = [1080, 720, 480, 360] as const;
export type Height = (typeof HEIGHTS)[number];

/** One clip's player, whoever makes it. */
export interface Player {
  readonly el: HTMLElement;
  readonly state: PlayerState;
  /** Seconds into the clip. */
  position(): number;
  /** Seconds it lasts, 0 while not known. */
  readonly long: number;
  readonly live: boolean;
  readonly title: string;
  readonly tracks: readonly Track[];
  /** The height of the picture as it comes in now, or 0 when it does not say. */
  readonly height: number;
  /** Whether it can be asked for another height. */
  readonly sized: boolean;
  /** The size its element is laid out at. */
  readonly box: { w: number; h: number };
  play(): void;
  pause(): void;
  seek(at: number): void;
  /** Starts over from nothing, for a player that no longer answers. */
  reload(at: number): void;
  setRate(rate: number): void;
  /** 0..1. */
  setVolume(volume: number): void;
  /** Silences it while its picture is being brought up. */
  hush(on: boolean): void;
  setSubtitles(s: Subtitles): void;
  setHeight(h: Height): void;
  dispose(): void;
}

export interface PlayerEvents {
  /** It cannot be played, and waiting will not help. */
  failed(why: string): void;
  ended(): void;
}

export const playerFor = (clip: Clip, at: number, on: PlayerEvents): Player => (clip.kind === 'youtube' ? new TubePlayer(clip.ref, at, on) : new FilePlayer(clip.ref, at, on));

const QUALITY: Record<string, number> = { highres: 4320, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
const BOX: Record<Height, { w: number; h: number }> = { 1080: { w: 1920, h: 1080 }, 720: { w: 1280, h: 720 }, 480: { w: 854, h: 480 }, 360: { w: 640, h: 360 } };
/** YouTube's words for what is wrong with a video. */
const refusal = (code: number): string => (code === 100 ? 'YouTube no longer has that video'
  : code === 101 || code === 150 ? 'Its owner does not let that video play outside YouTube' : 'YouTube cannot play that video here');

interface Info {
  currentTime?: unknown; duration?: unknown; playerState?: unknown; playbackQuality?: unknown;
  videoData?: { title?: unknown; isLive?: unknown };
  captions?: { track?: Named; tracklist?: Named[] };
}
interface Named { languageCode?: unknown; displayName?: unknown; kind?: unknown }

/**
 * YouTube's own player in a frame, spoken to as YouTube's embed script does. It says where it is four times a
 * second; in between its place is worked out. A page can neither read its picture nor name a quality: the
 * player picks one to suit its own size, so that is what is changed.
 */
/**
 * Milliseconds. YouTube's page speaks within two seconds of being asked for. One that has come and says nothing
 * for SILENT, or has not come at all in GONE, has failed, and nothing sent to it will ever be heard.
 */
const SILENT = 3000, GONE = 12000;

class TubePlayer implements Player {
  readonly el = document.createElement('div');
  private frame!: HTMLIFrameElement;
  /** What the player last said it was doing. */
  private said: PlayerState = 'loading';
  /** Where it was last sent, until it has run on from there: it goes on saying it plays for a moment after a jump. */
  private goal: number | null;
  long = 0; live = false; title = ''; height = 0; tracks: Track[] = [];
  readonly sized = true;
  box = BOX[720];
  private time = 0;
  private timeAt = 0;
  private rate = 1;
  private volume = 1;
  private silent = true;
  private heard = false;
  /** When this page is given up on, unless it speaks first. */
  private giveUp = 0;
  /** Subtitles YouTube wrote itself, which have to be asked for as such. */
  private auto = new Set<string>();
  private subtitles: Subtitles = { code: '', size: 0 };
  private readonly timer: number;

  constructor(private id: string, at: number, private on: PlayerEvents) {
    this.time = this.goal = at;
    addEventListener('message', this.hear);
    this.load(at);
    // It only talks to a page that has asked it to, and what is sent before it is ready is lost.
    this.timer = window.setInterval(() => { 
      if (this.heard) this.sound();
      else if (performance.now() > this.giveUp) this.load(this.goal ?? this.time);
      else this.listen();
    }, 700);
  }

  private load(at: number): void {
    const f = this.frame = document.createElement('iframe');
    f.width = String(this.box.w); f.height = String(this.box.h);
    f.allow = 'autoplay; encrypted-media';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.title = 'The big screen'; f.tabIndex = -1;
    // Silent at first: it is brought up behind a hush anyway, and a browser always lets a silent one start.
    f.src = `https://www.youtube-nocookie.com/embed/${this.id}?autoplay=1&mute=1&controls=0&disablekb=1&enablejsapi=1&fs=0&iv_load_policy=3&playsinline=1&rel=0&start=${Math.floor(at)}&origin=${encodeURIComponent(location.origin)}`;
    f.addEventListener('load', () => { this.giveUp = performance.now() + SILENT; this.listen(); });
    this.giveUp = performance.now() + GONE;
    this.heard = false; this.said = 'loading';
    this.el.replaceChildren(f);
  }

  private listen(): void { this.post({ event: 'listening', id: 1, channel: 'widget' }); }
  private post(m: object): void { this.frame.contentWindow?.postMessage(JSON.stringify(m), 'https://www.youtube-nocookie.com'); }
  private send(func: string, args: unknown[] = []): void { this.post({ event: 'command', func, args }); }

  private hear = (e: MessageEvent): void => {
    if (e.source !== this.frame.contentWindow || typeof e.data !== 'string') return;
    let d: { event?: string; info?: Info | number };
    try { d = JSON.parse(e.data) as typeof d; } catch { return; }
    const first = !this.heard;
    this.heard = true;
    if (d.event === 'onError') { this.on.failed(refusal(Number(d.info))); return; }
    const i = d.info;
    if (!i || typeof i !== 'object') return;
    if (typeof i.currentTime === 'number') {
      this.time = i.currentTime; this.timeAt = performance.now();
      if (this.goal !== null && this.time > this.goal + 0.05 && this.time < this.goal + 10) this.goal = null;
    }
    if (typeof i.duration === 'number') this.long = i.duration;
    if (i.videoData) { this.title = tidyTitle(i.videoData.title) || this.title; this.live = i.videoData.isLive === true; }
    if (typeof i.playbackQuality === 'string') this.height = QUALITY[i.playbackQuality] ?? 0;
    if (i.captions) this.readTracks(i.captions);
    if (typeof i.playerState === 'number') {
      const was = this.said;
      this.said = i.playerState === 1 ? 'playing' : i.playerState === 2 ? 'paused' : i.playerState === 0 ? 'ended' : 'loading';
      // It turns its own subtitles on as it starts, whatever was asked before.
      if (this.said === 'playing' && was !== 'playing') this.sayTracks();
      if (this.said === 'ended' && was !== 'ended') this.on.ended();
    }
    if (first) { this.sound(); this.send('setPlaybackRate', [this.rate]); }
  };

  private readTracks(c: NonNullable<Info['captions']>): void {
    const list = c.tracklist?.length ? c.tracklist : c.track?.languageCode ? [c.track] : [];
    const read = list.filter((t) => typeof t.languageCode === 'string').map((t) => ({ code: t.languageCode as string, name: tidyTitle(t.displayName) || (t.languageCode as string), auto: t.kind === 'asr' }));
    if (!read.length || read.length === this.tracks.length) return;
    this.tracks = read.map(({ code, name }) => ({ code, name }));
    this.auto = new Set(read.filter((t) => t.auto).map((t) => t.code));
    this.sayTracks();
  }

  private sayTracks(): void {
    if (!this.tracks.length) return;
    const { code, size } = this.subtitles, has = this.tracks.some((t) => t.code === code);
    this.send('setOption', ['captions', 'track', has ? { languageCode: code, ...(this.auto.has(code) && { kind: 'asr' }) } : {}]);
    if (has) this.send('setOption', ['captions', 'fontSize', size]);
  }

  private sound(): void {
    this.send('setVolume', [Math.round(this.volume * 100)]);
    this.send(this.silent || this.volume === 0 ? 'mute' : 'unMute');
  }

  get state(): PlayerState { return this.said === 'playing' && this.goal !== null ? 'loading' : this.said; }
  position(): number {
    return this.time + (this.state === 'playing' && this.timeAt ? Math.min(1, (performance.now() - this.timeAt) / 1000) * this.rate : 0);
  }
  play(): void { this.send('playVideo'); }
  pause(): void { this.send('pauseVideo'); }
  seek(at: number): void { this.time = this.goal = at; this.timeAt = 0; this.send('seekTo', [at, true]); }
  reload(at: number): void { this.time = this.goal = Math.floor(at); this.timeAt = 0; this.load(at); }
  setRate(rate: number): void { this.rate = rate; this.send('setPlaybackRate', [rate]); }
  setVolume(volume: number): void { if (volume !== this.volume) { this.volume = volume; this.sound(); } }
  hush(on: boolean): void { this.silent = on; this.sound(); }
  setSubtitles(s: Subtitles): void { this.subtitles = s; this.sayTracks(); }
  setHeight(h: Height): void {
    this.box = BOX[h];
    this.frame.width = String(this.box.w); this.frame.height = String(this.box.h);
  }
  dispose(): void { clearInterval(this.timer); removeEventListener('message', this.hear); this.el.remove(); }
}

/** A video file, played by the browser itself from wherever it is kept. */
class FilePlayer implements Player {
  readonly el = document.createElement('div');
  private video = document.createElement('video');
  readonly title = ''; readonly tracks: Track[] = []; readonly sized = false; readonly box = BOX[1080];
  private volume = 1;

  constructor(private ref: string, at: number, private on: PlayerEvents) {
    const v = this.video;
    v.playsInline = true; v.muted = true; v.preload = 'auto';
    v.addEventListener('error', () => { if (this.video.getAttribute('src')) this.on.failed('That video stopped working'); });
    v.addEventListener('ended', () => this.on.ended());
    this.el.append(v);
    this.reload(at);
  }

  get state(): PlayerState {
    const v = this.video;
    return v.ended ? 'ended' : v.seeking || (v.readyState < 3 && !v.paused) || v.readyState < 2 ? 'loading' : v.paused ? 'paused' : 'playing';
  }
  get long(): number { return Number.isFinite(this.video.duration) ? this.video.duration : 0; }
  get live(): boolean { return this.video.duration === Infinity; }
  get height(): number { return this.video.videoHeight; }

  position(): number { return this.video.currentTime; }
  play(): void { void this.video.play().catch(() => { /* Refused until the page is clicked, or overtaken by a pause: asked again. */ }); }
  pause(): void { this.video.pause(); }
  seek(at: number): void { this.video.currentTime = at; }
  reload(at: number): void { this.video.src = this.ref; this.video.currentTime = at; this.play(); }
  setRate(rate: number): void { this.video.defaultPlaybackRate = this.video.playbackRate = rate; }
  setVolume(volume: number): void { this.volume = volume; this.video.volume = volume; }
  hush(on: boolean): void { this.video.muted = on; this.video.volume = this.volume; }
  setSubtitles(): void { /* It has none. */ }
  setHeight(): void { /* It is what it is. */ }
  dispose(): void { this.video.removeAttribute('src'); this.video.load(); this.el.remove(); }
}
