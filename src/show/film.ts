import type { ErrorData, default as HlsPlayer } from 'hls.js';
import { addressOf, readCard, type FilmCard } from '../film/store';
import type { Cue } from '../film/subs';
import { FilePlayer, type PlayerEvents, type Subtitles, type Track } from './player';

/** Milliseconds between two looks for subtitles that are still being read out of the file. */
const LOOK = 5000;
/** Seconds of picture kept behind and ahead. */
const BEHIND = 60, AHEAD = 60;

/** A film from somebody's computer, watched in pieces from the store while the rest may still be on its way there. */
export class FilmPlayer extends FilePlayer {
  private hls: HlsPlayer | null = null;
  private card: FilmCard | null = null;
  /** Seconds that are there, by the list this browser last had. */
  private there = 0;
  private whole = false;
  private words = document.createElement('div');
  private wish: Subtitles = { code: '', size: 0 };
  private cues: Cue[] = [];
  private reading = '';
  private drawn = '';
  private gone = false;
  private mended = 0;
  private readonly timer: number;

  constructor(private id: string, on: PlayerEvents) {
    super('', on);
    this.words.className = 'film-words';
    this.el.append(this.words);
    this.timer = window.setInterval(() => this.draw(), 80);
    void this.look();
  }

  override get title(): string { return this.card?.title ?? ''; }
  override get long(): number { return this.whole ? this.there : this.card?.long ?? 0; }
  override get live(): boolean { return false; }
  override get skips(): boolean { return true; }
  override get ready(): number { return this.whole ? Infinity : this.there; }
  override get tracks(): readonly Track[] { return this.card?.tracks ?? []; }
  override get pick(): string { return this.card?.pick ?? ''; }

  private async look(): Promise<void> {
    while (!this.gone && !this.card?.whole) {
      try {
        const res = await fetch(addressOf(this.id, 'film.json'), { signal: AbortSignal.timeout(10000) });
        if (res.ok) this.card = readCard(await res.json()) ?? this.card;
      } catch { /* Asked again. */ }
      this.setSubtitles(this.wish);
      if (this.card?.whole) return;
      await new Promise((r) => setTimeout(r, LOOK));
    }
  }

  override reload(at: number): void { void this.load(at); }

  private async load(at: number): Promise<void> {
    const { default: Hls } = await import('hls.js/light');
    if (this.gone) return;
    this.hls?.destroy();
    const list = addressOf(this.id, 'list.m3u8');
    if (!Hls.isSupported()) { this.video.src = list; this.video.currentTime = at; this.play(); return; }
    // The list grows while the film comes in, which makes it look like something live: it is played from where the room is all the same.
    const hls = this.hls = new Hls({ startPosition: at, backBufferLength: BEHIND, maxBufferLength: AHEAD, maxMaxBufferLength: AHEAD * 2, liveDurationInfinity: false });
    hls.on(Hls.Events.LEVEL_UPDATED, (_, { details }) => { this.there = details.edge; this.whole = !details.live; });
    hls.on(Hls.Events.ERROR, (_, e: ErrorData) => {
      if (!e.fatal) return;
      if (e.type === Hls.ErrorTypes.NETWORK_ERROR && e.response?.code !== 404) { window.setTimeout(() => { if (hls === this.hls) hls.startLoad(); }, 1000); return; }
      // Once in a while a piece trips the browser up: put together again, it goes on.
      if (e.type === Hls.ErrorTypes.MEDIA_ERROR && this.mended++ < 3) { hls.recoverMediaError(); return; }
      this.on.failed(e.type === Hls.ErrorTypes.NETWORK_ERROR ? 'That video is no longer there' : 'That video stopped working');
    });
    hls.loadSource(list);
    hls.attachMedia(this.video);
    this.play();
  }

  /** The browser's own word for what hls.js deals with above. */
  protected override broke(): void { if (!this.hls) super.broke(); }

  override setSubtitles(s: Subtitles): void {
    this.wish = s;
    this.words.dataset.size = String(s.size);
    const file = this.card?.tracks.find((t) => t.code === s.code)?.file ?? '';
    if (file === this.reading) return;
    this.reading = file; this.cues = [];
    if (!file) return;
    void fetch(addressOf(this.id, file)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((cues: unknown) => {
      if (this.reading === file && Array.isArray(cues)) this.cues = cues.filter((c: Cue) => c && Number.isFinite(c.a) && Number.isFinite(c.b) && typeof c.t === 'string');
    }).catch(() => { if (this.reading === file) this.reading = ''; });
  }

  /** What is said now, as text and nothing else: the lines were written by somebody else's file. */
  private draw(): void {
    const at = this.position(), now = this.cues.filter((c) => c.a <= at && at < c.b), key = JSON.stringify(now);
    if (key === this.drawn) return;
    this.drawn = key;
    this.words.replaceChildren();
    for (const top of [true, false]) {
      const said = now.filter((c) => !!c.top === top);
      if (!said.length) continue;
      const box = document.createElement('div');
      box.className = top ? 'top' : 'low';
      let slant = false;
      for (const line of said.map((c) => c.t).join('\n').split('\n')) {
        const row = document.createElement('div'), text = document.createElement('span');
        // Arabic and Hebrew run the other way.
        text.dir = 'auto';
        for (const part of line.split(/(<\/?i>)/)) {
          if (part === '<i>' || part === '</i>') { slant = part === '<i>'; continue; }
          if (!part) continue;
          const words = document.createElement(slant ? 'i' : 'span');
          words.textContent = part;
          text.append(words);
        }
        row.append(text);
        box.append(row);
      }
      this.words.append(box);
    }
  }

  override dispose(): void { this.gone = true; clearInterval(this.timer); this.hls?.destroy(); this.hls = null; super.dispose(); }
}
