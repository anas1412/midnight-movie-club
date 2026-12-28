import { addressOf, closeFilm, openFilm, putPiece, Refusal, type Place } from './store';
import { languageOfFile, nameTrack, readSubtitles, type Cue } from './subs';

export interface Added { code: string; name: string; cues: Cue[] }
export interface Late { tracks: Added[]; pick: string }

export const languageIn = (code: string): string => { const [base] = code.split('~'); return base === 'xx' ? '' : base; };

export async function readFiles(files: File[], taken: string[]): Promise<{ tracks: Added[]; why: string }> {
  const tracks: Added[] = [], names = new Set(taken);
  let why = '';
  for (const f of files) {
    const cues = await readSubtitles(f), code = languageOfFile(f.name);
    if (!cues.length) { why = `There are no subtitles in ${f.name}`; continue; }
    tracks.push({ code: `${code || 'xx'}~${crypto.randomUUID().slice(0, 8)}`, name: nameTrack({ code, name: '' }, names), cues });
  }
  return { tracks, why };
}

const FIRST = 50, LAST = 99;
const ROOM = 8e6;

export class Giving {
  private n = FIRST;
  private own: Place | null = null;
  private last: Promise<unknown> = Promise.resolve();
  seen = performance.now();

  constructor(private film: () => Place | null) {}

  give(late: Late): Promise<string> {
    const given = this.last.then(() => this.put(late));
    this.last = given.catch(() => {});
    return given;
  }
  private async put(late: Late): Promise<string> {
    if (this.n > LAST) throw new Refusal('That is as many subtitles as one video can take');
    const { id, key } = this.film() ?? (this.own ??= await openFilm(ROOM)), n = this.n++;
    await putPiece(id, key, `subs-${n}.json`, JSON.stringify(late), AbortSignal.timeout(60000));
    return `${id}/${n}`;
  }

  stop(): void { if (this.own) closeFilm(this.own.id, this.own.key); this.own = null; }
}

const isCue = (v: unknown): v is Cue => { const c = v as Cue | null; return typeof c === 'object' && c !== null && Number.isFinite(c.a) && Number.isFinite(c.b) && typeof c.t === 'string'; };
export const cuesIn = (v: unknown): Cue[] => (Array.isArray(v) ? v.filter(isCue) : []);
export function readLate(v: unknown): Late {
  const l = v as Record<string, unknown> | null, all = Array.isArray(l?.tracks) ? (l.tracks as (Record<string, unknown> | null)[]) : [];
  const tracks = all.slice(0, 60).flatMap((t) => (t && typeof t.code === 'string' && t.code.length <= 40 && typeof t.name === 'string' && t.name.length <= 90 ? [{ code: t.code, name: t.name, cues: cuesIn(t.cues) }] : []));
  return { tracks, pick: tracks.some((t) => t.code === l?.pick) ? (l!.pick as string) : '' };
}
export async function fetchLate(ref: string): Promise<Late> {
  const [id, n] = ref.split('/'), res = await fetch(addressOf(id, `subs-${n}.json`), { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(String(res.status));
  return readLate(await res.json());
}
