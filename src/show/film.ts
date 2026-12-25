import type { ErrorData, default as HlsPlayer } from 'hls.js';
import { addressOf, readCard, type FilmCard } from '../film/store';
import { FilePlayer, type PlayerEvents, type Track } from './player';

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
  private gone = false;
  private mended = 0;

  constructor(private id: string, on: PlayerEvents) {
    super('', on);
    void this.look();
  }

  override get title(): string { return this.card?.title ?? ''; }
  override get long(): number { return this.whole ? this.there : this.card?.long ?? 0; }
  override get live(): boolean { return false; }
  override get skips(): boolean { return true; }
  override get ready(): number { return this.whole ? Infinity : this.there; }
  protected override get inside(): readonly Track[] { return this.card?.tracks ?? []; }
  override get pick(): string { return this.card?.pick ?? ''; }

  private async look(): Promise<void> {
    while (!this.gone && !this.card?.whole) {
      try {
        const res = await fetch(addressOf(this.id, 'film.json'), { signal: AbortSignal.timeout(10000) });
        if (res.ok) this.card = readCard(await res.json()) ?? this.card;
      } catch { /* Asked again. */ }
      this.found();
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

  protected override async fetchCues(code: string): Promise<unknown> {
    const res = await fetch(addressOf(this.id, this.card!.tracks.find((t) => t.code === code)!.file));
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  override dispose(): void { this.gone = true; this.hls?.destroy(); this.hls = null; super.dispose(); }
}
