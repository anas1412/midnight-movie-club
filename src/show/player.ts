import { cuesIn, type Added } from '../film/late';
import type { Cue } from '../film/subs';
import { tidyTitle } from './clip';
import { Words } from './words';

/** Subtitles a clip comes with. */
export interface Track { code: string; name: string }
export type PlayerState = 'loading' | 'playing' | 'paused' | 'ended';
/** How a person wants their subtitles: a language or '' for none, and a size from -1 (small) to 2. */
export interface Subtitles { code: string; size: number }
/** Heights of the picture that YouTube can be brought to. It goes by the size of its player, and never above or below these. */
export const HEIGHTS = [1080, 720, 480] as const;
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
  /** Languages its subtitles can be translated into besides. */
  readonly translations: readonly Track[];
  /** The speeds it can run at. */
  readonly rates: readonly number[];
  /** Whether one can skip in it. */
  readonly skips: boolean;
  /** Seconds of it that can be watched: all of them, except of a film that is still being sent. */
  readonly ready: number;
  /** The subtitles whoever put it on chose for everyone, or ''. */
  readonly pick: string;
  /** Whether this page draws its subtitles, so that it can be given more of them and show them earlier or later. */
  readonly draws: boolean;
  /** False once it is known to have no sound this browser can play. */
  readonly audible: boolean;
  /** The height of the picture as it comes in now, or 0 when it does not say. */
  readonly height: number;
  /** The heights it can be asked for: only those the video really comes in. */
  readonly heights: readonly Height[];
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
  /** Subtitles added since it started, besides its own. */
  setAdded(tracks: readonly Added[]): void;
  /** How many seconds later than written the subtitles on now are shown; fewer than none for earlier. */
  setShift(seconds: number): void;
  setHeight(h: Height): void;
  dispose(): void;
}

export interface PlayerEvents {
  /** It cannot be played, and waiting will not help. */
  failed(why: string): void;
  ended(): void;
}

const QUALITY: Record<string, number> = { highres: 4320, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
/** Which heights there are to choose from, out of the qualities YouTube says a video has. */
export const heightsOf = (levels: readonly unknown[]): Height[] => HEIGHTS.filter((h) => levels.some((l) => typeof l === 'string' && QUALITY[l] === h));
/** How many of the screen's own pixels across the player has to be for YouTube to send each height: measured, it takes the next one up from about these. */
const ACROSS: Record<Height, number> = { 1080: 1920, 720: 1200, 480: 800 };
/** YouTube allows no player lower than this. */
const LOWEST = 200;
/** The size to lay the player out at, in the page's pixels, of which a screen set to 125% has fewer than its own. */
export const boxFor = (h: Height, dpr: number): { w: number; h: number } => {
  const tall = Math.max(LOWEST, Math.round((ACROSS[h] * 9) / 16 / dpr));
  return { w: Math.round((tall * 16) / 9), h: tall };
};
/** YouTube's words for what is wrong with a video. */
const refusal = (code: number): string => (code === 100 ? 'YouTube no longer has that video'
  : code === 101 || code === 150 ? 'Its owner does not let that video play outside YouTube' : 'YouTube cannot play that video here');

interface Info {
  currentTime?: unknown; duration?: unknown; playerState?: unknown; playbackQuality?: unknown; availableQualityLevels?: unknown;
  videoData?: { title?: unknown; isLive?: unknown };
  captions?: { track?: Named; tracklist?: Named[]; translationLanguages?: Named[] };
  availablePlaybackRates?: unknown; progressState?: { allowSeeking?: unknown };
}
interface Named { languageCode?: unknown; displayName?: unknown; languageName?: unknown; kind?: unknown; is_translateable?: unknown }

/**
 * Milliseconds. YouTube's page speaks within two seconds of being asked for. One that has come and says nothing
 * for SILENT, or has not come at all in GONE, has failed, and nothing sent to it will ever be heard.
 */
const SILENT = 3000, GONE = 12000;

/**
 * YouTube's own player in a frame, spoken to as YouTube's embed script does. It says where it is four times a
 * second; in between its place is worked out. A page can neither read its picture nor name a quality: the
 * player picks one to suit its own size, so that is what is changed.
 */
export class TubePlayer implements Player {
  readonly el = document.createElement('div');
  private frame!: HTMLIFrameElement;
  /** What the player last said it was doing. */
  private said: PlayerState = 'loading';
  /** Where it was last sent, until it has run on from there: it goes on saying it plays for a moment after a jump. */
  private goal: number | null;
  long = 0; live = false; title = ''; height = 0; tracks: Track[] = []; translations: Track[] = [];
  rates: readonly number[] = [1]; skips = true;
  readonly ready = Infinity; readonly pick = ''; readonly draws = false;
  /** It never says. */
  readonly audible = true;
  heights: readonly Height[] = [];
  box = boxFor(720, devicePixelRatio);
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
  /** The ones it translates from, best first. */
  private source = '';
  /** How many languages it has said it translates into. */
  private offered = 0;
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
    if (i.videoData) { this.title = tidyTitle(i.videoData.title) || this.title; this.live = i.videoData.isLive === true; }
    if (typeof i.currentTime === 'number') {
      this.time = i.currentTime; this.timeAt = performance.now();
      // A live stream's clock is its own, started when the stream was: it is wherever it is.
      if (this.live) this.goal = null;
      if (this.goal !== null && this.time > this.goal + 0.05 && this.time < this.goal + 10) this.goal = null;
    }
    if (typeof i.duration === 'number') this.long = i.duration;
    if (Array.isArray(i.availableQualityLevels) && i.availableQualityLevels.length) this.heights = heightsOf(i.availableQualityLevels);
    if (Array.isArray(i.availablePlaybackRates)) this.rates = i.availablePlaybackRates.filter((r): r is number => typeof r === 'number' && r >= 0.25 && r <= 2);
    // It says no to everything until it has begun.
    if (i.progressState && this.said !== 'loading') this.skips = i.progressState.allowSeeking !== false;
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
    const named = (c.translationLanguages ?? []).filter((t) => typeof t.languageCode === 'string').map((t) => ({ code: t.languageCode as string, name: tidyTitle(t.languageName) || (t.languageCode as string) }));
    // Every word to it about subtitles is answered with this list, so only a new one is acted on.
    if (!read.length || (read.length === this.tracks.length && named.length <= this.offered)) return;
    this.offered = Math.max(this.offered, named.length);
    if (named.length) this.translations = named;
    // Subtitles somebody wrote make a better translation than those a machine heard, and English the best of all.
    const good = list.filter((t) => t.is_translateable === true).sort((a, b) => Number(a.kind === 'asr') - Number(b.kind === 'asr') || Number(b.languageCode === 'en') - Number(a.languageCode === 'en'));
    this.source = typeof good[0]?.languageCode === 'string' ? good[0].languageCode : '';
    if (!this.source) this.translations = [];
    this.tracks = read.map(({ code, name }) => ({ code, name }));
    this.auto = new Set(read.filter((t) => t.auto).map((t) => t.code));
    this.sayTracks();
  }

  private sayTracks(): void {
    if (!this.tracks.length) return;
    const { code, size } = this.subtitles, own = this.tracks.some((t) => t.code === code), into = own ? undefined : this.translations.find((t) => t.code === code);
    const from = own ? code : into ? this.source : '';
    this.send('setOption', ['captions', 'track', from ? { languageCode: from, ...(this.auto.has(from) && { kind: 'asr' }), ...(into && { translationLanguage: { languageCode: into.code, languageName: into.name } }) } : {}]);
    if (from) this.send('setOption', ['captions', 'fontSize', size]);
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
  setAdded(): void { /* It shows only its own. */ }
  setShift(): void { /* They are where they are. */ }
  setHeight(h: Height): void {
    this.box = boxFor(h, devicePixelRatio);
    this.frame.width = String(this.box.w); this.frame.height = String(this.box.h);
  }
  dispose(): void { clearInterval(this.timer); removeEventListener('message', this.hear); this.el.remove(); }
}

/** A video file, played by the browser itself from wherever it is kept. */
export class FilePlayer implements Player {
  readonly el = document.createElement('div');
  protected video = document.createElement('video');
  readonly heights: readonly Height[] = []; readonly box = { w: 1920, h: 1080 };
  readonly translations: readonly Track[] = []; readonly rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  readonly draws = true;
  private volume = 1;
  private words = new Words();
  private wish: Subtitles = { code: '', size: 0 };
  private added: readonly Added[] = [];
  private cues: Cue[] = [];
  /** The subtitles `cues` are of. */
  private reading = '';
  private shift = 0;
  private readonly drawing: number;

  /** Nothing is loaded before `reload`. */
  constructor(private ref: string, protected on: PlayerEvents) {
    const v = this.video;
    v.playsInline = true; v.muted = true; v.preload = 'auto';
    v.addEventListener('error', () => this.broke());
    v.addEventListener('ended', () => this.on.ended());
    this.el.append(v, this.words.el);
    this.drawing = window.setInterval(() => this.draw(), 80);
  }

  protected broke(): void { if (this.video.getAttribute('src')) this.on.failed('That video stopped working'); }
  get title(): string { return ''; }
  /** The subtitles it came with. */
  protected get inside(): readonly Track[] { return []; }
  get tracks(): readonly Track[] { return [...this.inside, ...this.added]; }
  get ready(): number { return Infinity; }
  get pick(): string { return ''; }

  get state(): PlayerState {
    const v = this.video;
    return v.ended ? 'ended' : v.seeking || (v.readyState < 3 && !v.paused) || v.readyState < 2 ? 'loading' : v.paused ? 'paused' : 'playing';
  }
  get long(): number { return Number.isFinite(this.video.duration) ? this.video.duration : 0; }
  get live(): boolean { return this.video.duration === Infinity; }
  get height(): number { return this.video.videoHeight; }
  /** A site that sends a file only from its beginning leaves nowhere to skip to. */
  get skips(): boolean { const s = this.video.seekable; return this.video.readyState < 1 || (s.length > 0 && s.end(s.length - 1) > 0); }
  /** Known only once some of it has played, and in Safari not at all. */
  get audible(): boolean {
    const v = this.video as HTMLVideoElement & { mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number };
    if (v.readyState < 2) return true;
    return v.mozHasAudio ?? !(v.webkitAudioDecodedByteCount === 0 && v.played.length > 0 && v.played.end(v.played.length - 1) - v.played.start(0) > 1);
  }

  position(): number { return this.video.currentTime; }
  play(): void { void this.video.play().catch(() => { /* Refused until the page is clicked, or overtaken by a pause: asked again. */ }); }
  pause(): void { this.video.pause(); }
  seek(at: number): void { this.video.currentTime = at; }
  reload(at: number): void { this.video.src = this.ref; this.video.currentTime = at; this.play(); }
  setRate(rate: number): void { this.video.defaultPlaybackRate = this.video.playbackRate = rate; }
  setVolume(volume: number): void { this.volume = volume; this.video.volume = volume; }
  hush(on: boolean): void { this.video.muted = on; this.video.volume = this.volume; }
  setSubtitles(s: Subtitles): void {
    this.wish = s;
    this.words.size = s.size;
    const code = this.tracks.some((t) => t.code === s.code) ? s.code : '';
    if (code === this.reading) return;
    this.reading = code; this.cues = [];
    if (!code) return;
    const added = this.added.find((t) => t.code === code);
    if (added) { this.cues = added.cues; return; }
    void this.fetchCues(code).then((cues) => { if (this.reading === code) this.cues = cuesIn(cues); }, () => {
      // Tried again before long, if they are still wanted.
      window.setTimeout(() => { if (this.reading === code) { this.reading = ''; this.setSubtitles(this.wish); } }, 3000);
    });
  }
  /** The lines of a set it came with. */
  protected fetchCues(_: string): Promise<unknown> { return Promise.resolve([]); }
  /** There may be more of them than before: the ones wished for, perhaps. */
  protected found(): void { this.setSubtitles(this.wish); }
  setAdded(tracks: readonly Added[]): void { this.added = tracks; this.found(); }
  setShift(seconds: number): void { this.shift = seconds; }
  private draw(): void {
    const at = this.position() - this.shift;
    this.words.say(this.cues.filter((c) => c.a <= at && at < c.b));
  }
  setHeight(): void { /* It is what it is. */ }
  dispose(): void { clearInterval(this.drawing); this.reading = ''; this.video.removeAttribute('src'); this.video.load(); this.el.remove(); }
}
