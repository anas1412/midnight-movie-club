import { titleOf } from '../show/clip';
import type { FromPack, Look, Sound, ToPack } from './pack.worker';
import { planFor } from './plan';
import { closeFilm, freeRoom, measure, openFilm, Refusal, type Place } from './store';
import { languageOfFile, nameTracks, readSubtitles, SUBTITLE_FILES, type Cue } from './subs';

/** Seconds of a film that must be there before it starts, so that nobody catches up with it at once. */
const START = 16;
const SUBTITLES = /\.(srt|vtt|ass|ssa)$/i;
/** What the file chooser offers. */
export const ACCEPT = `video/*,.mkv,.ts,.m2ts,${SUBTITLE_FILES}`;
export const isSubtitles = (f: File): boolean => SUBTITLES.test(f.name);

interface Track { code: string; name: string; n?: number; cues?: Cue[] }

/** One film of this person's own, from the file they chose to the last piece of it sent. The work is done in a worker, out of the game's way. */
export class Sending {
  readonly title: string;
  look: Look | null = null;
  tracks: Track[] = [];
  /** Which of `tracks` everyone starts with, or -1. */
  pick = -1;
  /** Which sound goes out, by its number, or 0 when there is none that can. */
  sound = 0;
  state: 'looking' | 'ready' | 'starting' | 'sending' | 'done' | 'failed' = 'looking';
  why = '';
  /** Seconds of it that are there. */
  ready = 0;
  /** What it is called in the store, once it is there. */
  id = '';
  private key = '';
  private worker = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
  /** How fast the line is and how much room there is, asked for while the person is still choosing. */
  private way: Promise<{ up: number; free: number }>;
  private started: ((why: string) => void) | null = null;

  constructor(readonly file: File, private changed: () => void) {
    this.title = titleOf(file.name) || 'A video';
    this.worker.onmessage = ({ data }: MessageEvent<FromPack>) => this.hear(data);
    this.worker.onerror = () => this.fail('That video could not be converted. Share your screen instead');
    this.ask({ do: 'look', file });
    this.way = freeRoom().then(async (free) => ({ free, up: await measure() }));
    this.way.catch(() => { /* Told when it is started. */ });
  }

  private ask(m: ToPack): void { this.worker.postMessage(m); }

  private hear(m: FromPack): void {
    if (m.say === 'look') {
      const { look } = m;
      if (!look.plays && !look.reads) { this.fail(`This browser cannot read ${look.codec === 'hevc' ? 'H.265' : 'that kind of'} video. Share your screen instead`); return; }
      this.look = look;
      const heard = look.sounds.filter((s) => s.plays);
      this.sound = (heard.find((s) => s.chosen) ?? heard[0])?.n ?? 0;
      this.tracks.push(...look.inside.map((t) => ({ code: t.code, name: t.name, n: t.n })));
      this.state = 'ready';
    } else if (m.say === 'sent') {
      this.ready = m.ready;
      if (m.ready >= Math.min(START, this.look!.long - 2)) this.begin();
    } else if (m.say === 'done') { this.begin(); this.ready = this.look!.long; this.state = 'done'; this.worker.terminate(); } else { this.fail(m.why); return; }
    this.changed();
  }

  private begin(): void {
    if (this.state !== 'starting') return;
    this.state = 'sending';
    this.started?.('');
    this.started = null;
  }

  private fail(why: string): void {
    if (this.state === 'failed') return;
    // What is there already can still be watched, unless nobody was told of it yet.
    if (this.state !== 'sending' && this.id) closeFilm(this.id, this.key);
    this.state = 'failed'; this.why = why;
    this.worker.terminate();
    this.started?.(why);
    this.started = null;
    this.changed();
  }

  /** Subtitle files that go with it. The last one is what everyone starts with. */
  async add(files: File[]): Promise<string> {
    let why = '';
    for (const f of files) {
      const cues = await readSubtitles(f);
      if (!cues.length) { why = `There are no subtitles in ${f.name}`; continue; }
      const code = languageOfFile(f.name);
      this.tracks.unshift({ code, name: code ? '' : 'Subtitles', cues });
      this.pick = 0;
    }
    this.changed();
    return why;
  }

  /** The subtitles as the menu will call them. */
  get named(): { code: string; name: string }[] { return nameTracks(this.tracks); }
  /** The sounds there are to choose from. */
  get sounds(): { n: number; name: string }[] {
    const heard = this.look?.sounds.filter((s) => s.plays) ?? [];
    return nameTracks(heard.map((s: Sound) => ({ n: s.n, code: s.code, name: s.name || (s.code ? '' : `Sound ${s.n}`) }))).map(({ n, name }) => ({ n, name }));
  }
  /** What is worth knowing before it starts: sound that will be missing. */
  get warning(): string {
    const all = this.look?.sounds ?? [];
    return all.length && !this.sound ? 'Its sound is of a kind that cannot be sent, so it will be silent' : '';
  }

  /** Starts sending. Resolves to '' once enough is there to start watching, or to why it cannot be. */
  async start(): Promise<string> {
    if (this.state !== 'ready') return this.why;
    this.state = 'starting';
    this.changed();
    try {
      const look = this.look!, { up, free } = await this.way;
      const plan = planFor({ bytes: this.file.size, long: look.long, width: look.width, height: look.height, plays: look.plays, up, free });
      if (!plan) throw new Refusal(up < 2e6 ? 'Your connection sends too slowly for a video' : 'There is no room for a video this long right now');
      if (!plan.copy && !look.reads) throw new Refusal('Your connection is too slow for this video as it is, and this browser cannot make it smaller');
      const film = await openFilm(plan.size);
      // It was taken back meanwhile.
      if ((this.state as string) !== 'starting') { closeFilm(film.id, film.key); return this.why; }
      this.id = film.id; this.key = film.key;
      const result = new Promise<string>((done) => { this.started = done; });
      this.ask({ do: 'send', job: { ...film, plan, sound: this.sound, title: this.title, long: look.long, tracks: this.tracks, pick: this.named[this.pick]?.code ?? '' } });
      return await result;
    } catch (e) {
      this.fail(e instanceof Refusal ? e.message : 'Videos cannot be sent right now');
      return this.why;
    }
  }

  /** Where it is kept, for what is added to it later. */
  get place(): Place | null { return this.id && this.state !== 'failed' ? { id: this.id, key: this.key } : null; }

  /** It is no longer wanted: nothing more goes up, and what did comes out again. */
  stop(): void {
    this.state = 'failed';
    this.worker.terminate();
    if (this.id) closeFilm(this.id, this.key);
    this.started?.('');
    this.started = null;
  }

  /** How far it is, in hundredths, from being ready to start. */
  get nearly(): number { return this.look ? Math.min(99, Math.floor((this.ready / Math.min(START, this.look.long)) * 100)) : 0; }
  get percent(): number { return this.look ? Math.min(100, Math.floor((this.ready / this.look.long) * 100)) : 0; }
}
