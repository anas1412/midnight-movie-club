import { assText, plainText, tidy, type Cue } from './subs';

/** Subtitles inside a Matroska file. */
export interface MkvTrack {
  n: number;
  /** As the file has it: three letters, or a full tag. */
  language: string;
  name: string;
  chosen: boolean;
  kind: 'text' | 'ass';
  /** How its lines are packed: not at all, squeezed, or with their first bytes left out. */
  packed: null | 'zlib' | Uint8Array;
}

const SEGMENT = 0x18538067, INFO = 0x1549a966, TRACKS = 0x1654ae6b, CLUSTER = 0x1f43b675, SCALE = 0x2ad7b1, TIME = 0xe7, GROUP = 0xa0, BLOCK = 0xa1, LASTS = 0x9b;
const KINDS: Record<string, MkvTrack['kind']> = { 'S_TEXT/UTF8': 'text', 'S_TEXT/ASCII': 'text', 'S_TEXT/WEBVTT': 'text', 'S_TEXT/ASS': 'ass', 'S_TEXT/SSA': 'ass', S_ASS: 'ass', S_SSA: 'ass' };
/** Bytes read from the disk at once. */
const WINDOW = 4 << 20;

const text = new TextDecoder();
const number = (b: Uint8Array): number => b.reduce((n, x) => n * 256 + x, 0);

/** Reads a file here and there without holding more than a piece of it. */
class Reader {
  private at = 0;
  private piece = new Uint8Array(0);
  constructor(private file: Blob) {}
  get size(): number { return this.file.size; }

  async bytes(at: number, length: number): Promise<Uint8Array> {
    const end = Math.min(at + length, this.file.size);
    if (at < this.at || end > this.at + this.piece.length) {
      this.piece = new Uint8Array(await this.file.slice(at, Math.max(end, at + WINDOW)).arrayBuffer());
      this.at = at;
    }
    return this.piece.subarray(at - this.at, end - this.at);
  }

  /** The element that begins at `at`: its name, where its content begins, and how long that is (-1 when it does not say). */
  async element(at: number): Promise<{ id: number; from: number; size: number } | null> {
    const e = header(await this.bytes(at, 12), 0);
    return e && { ...e, from: at + e.from };
  }
}

function header(b: Uint8Array, at: number): { id: number; from: number; size: number } | null {
  const wide = (x: number): number => Math.clz32(x) - 23, idLength = wide(b[at] ?? 0);
  if (idLength > 4 || at + idLength >= b.length) return null;
  const id = number(b.subarray(at, at + idLength)), s = at + idLength, sizeLength = wide(b[s]);
  if (sizeLength > 8 || s + sizeLength > b.length) return null;
  let size = b[s] & (0xff >> sizeLength), all = size === 0xff >> sizeLength;
  for (let i = 1; i < sizeLength; i++) { size = size * 256 + b[s + i]; all &&= b[s + i] === 0xff; }
  return { id, from: s + sizeLength, size: all ? -1 : size };
}

/** The elements side by side in `b`. */
function* inside(b: Uint8Array): Generator<[number, Uint8Array]> {
  for (let at = 0; at < b.length;) {
    const e = header(b, at);
    if (!e || e.size < 0) return;
    yield [e.id, b.subarray(e.from, e.from + e.size)];
    at = e.from + e.size;
  }
}

function track(entry: Uint8Array): MkvTrack | null {
  const t: MkvTrack = { n: 0, language: 'eng', name: '', chosen: true, kind: 'text', packed: null };
  let type = 0, codec = '';
  for (const [id, b] of inside(entry)) {
    if (id === 0xd7) t.n = number(b);
    else if (id === 0x83) type = number(b);
    else if (id === 0x86) codec = text.decode(b).replace(/\0+$/, '');
    else if (id === 0x22b59c) { if (!t.language.includes('-')) t.language = text.decode(b).replace(/\0+$/, ''); }
    else if (id === 0x22b59d) t.language = text.decode(b).replace(/\0+$/, '');
    else if (id === 0x536e) t.name = text.decode(b).replace(/\0+$/, '');
    else if (id === 0x88) t.chosen = number(b) === 1;
    else if (id === 0x6d80) for (const [i1, e1] of inside(b)) if (i1 === 0x6240) for (const [i2, e2] of inside(e1)) if (i2 === 0x5034) {
      let way = 0, start = new Uint8Array(0);
      for (const [i3, e3] of inside(e2)) if (i3 === 0x4254) way = number(e3); else if (i3 === 0x4255) start = e3.slice();
      t.packed = way === 3 ? start : 'zlib';
    }
  }
  if (type !== 17 || !KINDS[codec]) return null;
  t.kind = KINDS[codec];
  return t;
}

/** Goes through the file's top elements and its clusters' in the order they lie. `see` gets each and answers whether to go on. */
async function walk(r: Reader, see: (id: number, from: number, size: number) => Promise<boolean>): Promise<void> {
  for (let at = 0; at < r.size;) {
    const e = await r.element(at);
    if (!e) return;
    // What only holds others is stepped into; nothing needs to know where it ends.
    if (e.id === SEGMENT || e.id === CLUSTER) { at = e.from; continue; }
    if (e.size < 0 || !(await see(e.id, e.from, e.size))) return;
    at = e.from + e.size;
  }
}

/** The subtitles a Matroska file holds as text. Those kept as pictures, as on a Blu-ray, are left out. */
export async function mkvTracks(file: Blob): Promise<MkvTrack[]> {
  const r = new Reader(file), found: MkvTrack[] = [];
  if (number((await r.bytes(0, 4)).slice()) !== 0x1a45dfa3) return found;
  await walk(r, async (id, from, size) => {
    if (id !== TRACKS) return true;
    for (const [i, b] of inside(await r.bytes(from, size))) { const t = i === 0xae ? track(b) : null; if (t) found.push(t); }
    return false;
  });
  return found;
}

const unpack = async (b: Uint8Array, how: MkvTrack['packed']): Promise<Uint8Array> => {
  if (!how) return b;
  if (how === 'zlib') return new Uint8Array(await new Response(new Blob([b.slice()]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const all = new Uint8Array(how.length + b.length);
  all.set(how); all.set(b, how.length);
  return all;
};

/** Reads the whole file once, stepping over picture and sound, for the lines of `tracks`. Stops when `stopped` says so. */
export async function mkvCues(file: Blob, tracks: readonly MkvTrack[], stopped: () => boolean = () => false): Promise<Map<number, Cue[]>> {
  const r = new Reader(file), found = new Map<number, Cue[]>(tracks.map((t) => [t.n, []])), byNumber = new Map(tracks.map((t) => [t.n, t]));
  if (!tracks.length) return found;
  let scale = 1e6, time = 0;
  await walk(r, async (id, from, size) => {
    if (stopped()) return false;
    if (id === INFO) { for (const [i, b] of inside(await r.bytes(from, size))) if (i === SCALE) scale = number(b); }
    else if (id === TIME) time = number(await r.bytes(from, size));
    else if (id === GROUP) {
      const first = header(await r.bytes(from, 24), 0);
      // Whose it is stands at the front of its block. A number past 126 takes two bytes.
      if (first?.id === BLOCK) { const b = await r.bytes(from + first.from, 2), n = b[0] & 0x80 ? b[0] & 0x7f : ((b[0] & 0x3f) << 8) | b[1]; if (!byNumber.has(n)) return true; }
      let block: Uint8Array | null = null, lasts = 0;
      for (const [i, b] of inside((await r.bytes(from, size)).slice())) if (i === BLOCK) block = b; else if (i === LASTS) lasts = number(b);
      if (!block) return true;
      const wide = block[0] & 0x80 ? 1 : 2, t = byNumber.get(wide === 1 ? block[0] & 0x7f : ((block[0] & 0x3f) << 8) | block[1]);
      if (!t) return true;
      const off = ((block[wide] << 8) | block[wide + 1]) << 16 >> 16, line = text.decode(await unpack(block.subarray(wide + 3), t.packed));
      const a = ((time + off) * scale) / 1e9, said = t.kind === 'ass' ? assText(line.split(',').slice(8).join(',')) : plainText(line);
      found.get(t.n)!.push({ a, b: a + (lasts * scale) / 1e9, t: said.t, ...(said.top && { top: true }) });
    }
    return true;
  });
  for (const [n, cues] of found) found.set(n, tidy(cues));
  return found;
}
