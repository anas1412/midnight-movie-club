/** What every browser in a room tells the others about its guest. Sent many times a second. */
import { isTable, type Table } from '../play/cards';
export interface GuestState {
  /** Which guest in the cast this is. */
  i: number;
  x: number; z: number; yaw: number;
  /** Index of the seat taken, or -1 when standing. */
  seat: number;
  /** Where the head is turned. */
  gy: number; gp: number;
  /** How high the guest's feet stand: 0 in the hall, the cinema's floor upstairs, in between on the stairs. A jump does not change it. */
  y: number;
  /** Seconds into a jump; left out when there is none. A copy of the page from before there were jumps neither sends it nor minds it. */
  j?: number;
  /** The emote under way, by its place in the list (characters/emotes.ts), and seconds since it began; left out, as `j` is, when there is none. */
  e?: number; et?: number;
  /** Which dance that is, by its place in the list (characters/dances.ts); left out when it is the guest's usual one, or none. */
  d?: number;
  /**
   * What is in their hands, left out when nothing is: [1, drink, how much is left, seconds since a sip began or -1, and since
   * it was raised or -1], [2, book], [3] for the bar's shaker, [4] for the piano's keys,
   * [5, treat, how much is left, seconds since a mouthful began or -1] (characters/holding.ts).
   */
  h?: number[];
  /** What they have on, as places in the wardrobe (characters/wardrobe.ts): hat, clothes, gloves, shoes. Left out for what they came in. */
  w?: number[];
  /** And from the last rail, the accessories: apart, for pages that know only the first four. */
  a?: number;
  /** What they have in their hands is held out to a guest: [whom, which offer this is] (play/giving.ts). */
  o?: number[];
  /** Their answer to an offer: [whose, which one, taken or not]. */
  k?: number[];
}

/**
 * Goes up whenever the messages change. A host and a guest on different numbers cannot
 * understand each other, which happens when one of them has an older copy of the page open.
 */
export const PROTOCOL = 26;

/** The longest name a person may go by, in letters: what fits the line on the door's plate (ui/arrival.ts). */
export const NAME_LIMIT = 14;

/** What someone typed as their name, as one clean line: no control or direction-changing characters, no doubled spaces. '' when nothing is left. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const line = raw.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/gu, '').trim();
  return [...line].slice(0, NAME_LIMIT).join('').trim();
}

/** A name as it may arrive from another browser: already clean, and not empty. */
export const validName = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= NAME_LIMIT * 2 && cleanName(v) === v;

/**
 * Something every browser plays for itself, so that no picture is sent through the room: a YouTube video
 * (`ref` is its id), a link straight to a video file (`ref` is its address), or a film somebody sent up
 * from their own computer (`ref` is its name in the store, see `film/store.ts`).
 */
export interface Clip {
  /** Its own, made by whoever put it on. */
  id: string;
  kind: 'youtube' | 'link' | 'film';
  ref: string;
  /** '' until somebody knows it. */
  title: string;
  /** The guest who put it on, or -1 once they have left. */
  by: number;
  /** Seconds into it where it starts. */
  from: number;
}

/** What is on the big screen: `clip` was `at` seconds in when the host's clock said `t`, and has run on from there unless it is `paused`, or on `hold` while somebody's picture loads. */
export interface Reel {
  clip: Clip;
  at: number; t: number;
  rate: number;
  paused: boolean; hold: boolean;
  /** Starts over when it ends, instead of making way for what comes next. */
  again: boolean;
  /** Goes up with every start and every skip. */
  mark: number;
  /** A live stream: it has no length, and nobody can skip in it. */
  live: boolean;
  /** How long it is in seconds, or 0 while nobody knows. */
  long: number;
  /** The guest the remote was handed to, or -1 while it is with whoever put the clip on (see `holderOf`). */
  run: number;
  /** Where the subtitles are that were added for everyone since it started (see `film/late.ts`), or ''. */
  words: string;
  /** How many seconds later than written each set of subtitles is shown to everyone, by its code. */
  shifts: [string, number][];
}

/** What someone wants done with the big screen. The host decides whether they may. */
export type Ask =
  | { do: 'add'; clip: Clip }
  /** Takes a clip back out of the line. */
  | { do: 'drop'; id: string }
  | { do: 'play' } | { do: 'pause' } | { do: 'stop' } | { do: 'next' }
  | { do: 'seek'; at: number }
  | { do: 'rate'; rate: number }
  | { do: 'repeat'; on: boolean }
  /** Hands the remote to guest `to`. */
  | { do: 'give'; to: number }
  /** Subtitles for everyone, for clip `id`: where they are, or how many seconds later one set of them is shown. */
  | { do: 'words'; id: string; ref: string }
  | { do: 'shift'; id: string; code: string; by: number };

export type Message =
  /** Host to someone at the door: which guests are already taken. Sent again if their pick was just taken. */
  | { t: 'hello'; v?: number; taken: number[] }
  /**
   * Someone at the door asks to play guest `i`. `k` is a secret this browser keeps for as long
   * as the page is open: a browser that lost its link and comes back with the same `k` gets its
   * guest back even if the host has not noticed it was gone. `name` is what the person is called.
   */
  | { t: 'pick'; v?: number; i: number; k: string; name: string }
  /** Host to someone at the door whose copy of the game is a different version. */
  | { t: 'mismatch' }
  /** Host to a newcomer: the guest is yours, and who else is here. `studio` is the secret name of the room's studio, told only to those let in; `media` is what each guest is called in there. */
  | { t: 'welcome'; you: number; taken: number[]; sharing: number; host: number; lock: boolean; show: boolean; channel: number; ids: [number, string][]; names: [number, string][]; studio: string; media: [number, string][] }
  /** Host to a newcomer when every guest is taken. */
  | { t: 'full' }
  | { t: 'state'; s: GuestState }
  /** `id` is the newcomer's address, so the others can open a voice link to them; `name` is what they are called. */
  | { t: 'join'; i: number; id: string; name: string }
  | { t: 'leave'; i: number }
  /**
   * A guest to the host: I play `from` and would like to play `to`. The host to everyone: they do now.
   * The host answers the asker alone with `to` equal to `from` when it cannot be done.
   */
  | { t: 'swap'; from: number; to: number }
  /** Host to everyone: guest `to` is the host from now on. Everyone walks back in under them. */
  | { t: 'handover'; to: number }
  /** Guest `by` started (`on`) or stopped sharing a screen. */
  | { t: 'share'; on: boolean; by: number }
  /** What guest `by` is called in the studio, where the screen and voices travel; '' when they could not get in and need a direct link. */
  | { t: 'media'; by: number; id: string }
  /** Guest `by` said something. */
  | { t: 'chat'; by: number; text: string }
  /** Host to everyone: the show on the big screen is running (`on`) or stopped. */
  | { t: 'show'; on: boolean }
  /** Guest `by` is at the piano: keys pressed and let go, as [note, how hard (0 is let go), milliseconds after the first of them]. */
  | { t: 'notes'; by: number; n: [number, number, number][] }
  /** A guest at the card table to the host: what they do. */
  | { t: 'play'; move: number }
  /** Host to everyone, and to each newcomer: how the card table stands (play/cards.ts). */
  | { t: 'table'; table: Table }
  /** The television's channel, `i` in the channel list. Anyone may turn it: a guest tells the host, the host tells everyone. */
  | { t: 'channel'; i: number }
  /** Host to everyone: only the host may share a screen (`on`), or anyone may. */
  | { t: 'lock'; on: boolean }
  /** Host to everyone, and to each newcomer: what is on the big screen, what comes next, and the host's clock `h` as this was sent. */
  | { t: 'reel'; reel: Reel | null; next: Clip[]; h: number }
  /** A guest to the host. */
  | { t: 'ask'; ask: Ask }
  /** A guest to the host: my picture is up at `mark`, or has stopped to load. */
  | { t: 'cue'; mark: number; ok: boolean }
  /** What does your clock say? `c` is the asker's own, sent back with the answer. */
  | { t: 'ping'; c: number }
  | { t: 'pong'; c: number; h: number };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const address = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;
const studioName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{32}$/.test(v);
const mediaId = (v: unknown): v is string => typeof v === 'string' && /^([A-Za-z0-9_-]{8,80}\.[A-Za-z0-9_-]{32})?$/.test(v);
const index = (v: unknown): v is number => num(v) && Number.isInteger(v) && v >= -1 && v < 64;

const some = (v: unknown, max: number): v is number => num(v) && v >= 0 && v <= max;
/** A week, in seconds: longer than any film, though a live stream's clock may run past it. */
const AGES = 1e9;

/** The furthest subtitles can be moved, in seconds, and how many sets of them are remembered as moved. */
export const FURTHEST = 600, MOVED = 20;
const isWords = (v: unknown): v is string => typeof v === 'string' && /^([a-z0-9]{32}\/\d{2})?$/.test(v);
const isCode = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;
const isShift = (v: unknown): v is number => num(v) && Math.abs(v) <= FURTHEST;

const isClip = (v: unknown): v is Clip => {
  const c = v as Record<string, unknown> | null;
  return typeof c === 'object' && c !== null && validKey(c.id) && index(c.by) && some(c.from, 86400) && typeof c.title === 'string' && c.title.length <= 240
    && typeof c.ref === 'string' && ((c.kind === 'youtube' && /^[\w-]{11}$/.test(c.ref)) || (c.kind === 'film' && /^[a-z0-9]{32}$/.test(c.ref)) || (c.kind === 'link' && c.ref.length <= 2000 && /^https:\/\/[^/]/.test(c.ref)));
};
const isReel = (v: unknown): v is Reel => {
  const r = v as Record<string, unknown> | null;
  return typeof r === 'object' && r !== null && isClip(r.clip) && some(r.at, AGES) && num(r.t) && num(r.rate) && r.rate >= 0.25 && r.rate <= 2
    && typeof r.paused === 'boolean' && typeof r.hold === 'boolean' && typeof r.again === 'boolean' && typeof r.live === 'boolean' && some(r.mark, AGES) && some(r.long, AGES)
    && index(r.run) && isWords(r.words) && Array.isArray(r.shifts) && r.shifts.length <= MOVED && r.shifts.every((s) => Array.isArray(s) && s.length === 2 && isCode(s[0]) && isShift(s[1]));
};
const isAsk = (v: unknown): v is Ask => {
  const a = v as Record<string, unknown> | null;
  if (typeof a !== 'object' || a === null) return false;
  switch (a.do) {
    case 'play': case 'pause': case 'stop': case 'next': return true;
    case 'add': return isClip(a.clip);
    case 'drop': return validKey(a.id);
    case 'seek': return some(a.at, AGES);
    case 'rate': return num(a.rate) && a.rate >= 0.25 && a.rate <= 2;
    case 'repeat': return typeof a.on === 'boolean';
    case 'give': return index(a.to) && a.to >= 0;
    case 'words': return validKey(a.id) && isWords(a.ref) && a.ref !== '';
    case 'shift': return validKey(a.id) && isCode(a.code) && isShift(a.by);
    default: return false;
  }
};

/** Checks something received from another browser before it is trusted. */
export function isMessage(v: unknown): v is Message {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Record<string, unknown>;
  switch (m.t) {
    case 'full': case 'mismatch': return true;
    case 'hello': return Array.isArray(m.taken) && m.taken.length < 64 && m.taken.every((n) => index(n) && n >= 0);
    case 'leave': return index(m.i) && m.i >= 0;
    case 'pick': return index(m.i) && m.i >= 0 && validKey(m.k) && validName(m.name);
    case 'handover': return index(m.to) && m.to >= 0;
    case 'swap': return index(m.from) && m.from >= 0 && index(m.to) && m.to >= 0;
    case 'join': return index(m.i) && m.i >= 0 && address(m.id) && validName(m.name);
    case 'share': return typeof m.on === 'boolean' && index(m.by) && m.by >= 0;
    case 'media': return index(m.by) && m.by >= 0 && mediaId(m.id);
    case 'lock': case 'show': return typeof m.on === 'boolean';
    case 'channel': return index(m.i) && m.i >= 0;
    case 'reel': return (m.reel === null || isReel(m.reel)) && Array.isArray(m.next) && m.next.length <= 64 && m.next.every(isClip) && num(m.h);
    case 'ask': return isAsk(m.ask);
    case 'notes': return index(m.by) && m.by >= 0 && Array.isArray(m.n) && m.n.length > 0 && m.n.length <= 32
      && m.n.every((p) => Array.isArray(p) && p.length === 3 && num(p[0]) && Number.isInteger(p[0]) && p[0] >= 21 && p[0] <= 108 && some(p[1], 1) && some(p[2], 1000));
    case 'play': return index(m.move) && m.move >= 0 && m.move < 4;
    case 'table': return isTable(m.table);
    case 'cue': return some(m.mark, AGES) && typeof m.ok === 'boolean';
    case 'ping': return num(m.c);
    case 'pong': return num(m.c) && num(m.h);
    case 'chat': return index(m.by) && m.by >= 0 && typeof m.text === 'string' && m.text.length > 0 && m.text.length <= 200;
    case 'welcome': return index(m.you) && m.you >= 0 && index(m.sharing) && index(m.host) && m.host >= 0 && typeof m.lock === 'boolean' && typeof m.show === 'boolean' && index(m.channel) && m.channel >= 0
      && Array.isArray(m.ids) && m.ids.length < 64 && m.ids.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && address(p[1]))
      && Array.isArray(m.names) && m.names.length < 64 && m.names.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && validName(p[1]))
      && studioName(m.studio) && Array.isArray(m.media) && m.media.length < 64 && m.media.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && mediaId(p[1])) && Array.isArray(m.taken) && m.taken.length < 64 && m.taken.every((n) => index(n) && n >= 0);
    case 'state': {
      const s = m.s as Record<string, unknown> | null;
      return typeof s === 'object' && s !== null && index(s.i) && s.i >= 0 && index(s.seat)
        && num(s.x) && num(s.z) && num(s.yaw) && num(s.gy) && num(s.gp) && num(s.y) && s.y >= -1 && s.y <= 10
        && (s.j === undefined || (num(s.j) && s.j >= 0 && s.j <= 5))
        && (s.e === undefined ? s.et === undefined : index(s.e) && s.e >= 0 && s.e < 64 && num(s.et) && s.et >= 0)
        && (s.d === undefined || (s.e !== undefined && index(s.d) && s.d >= 0 && s.d < 64))
        && (s.a === undefined || (Number.isInteger(s.a) && (s.a as number) >= 0 && (s.a as number) < 100))
        && [[s.o, 2], [s.k, 3]].every(([v, n]) => v === undefined || (Array.isArray(v) && v.length === n && v.every((q) => Number.isInteger(q) && (q as number) >= 0 && (q as number) < 100)))
        && (s.w === undefined || (Array.isArray(s.w) && s.w.length === 4 && s.w.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 100)))
        && (s.h === undefined || (Array.isArray(s.h) && s.h.length > 0 && s.h.length <= 5 && s.h.every((n) => num(n) && n >= -1 && n < 1000)))
        && Math.abs(s.x) < 100 && Math.abs(s.z) < 100;
    }
    default: return false;
  }
}

/** A browser's returning secret: 16 to 64 lower-case letters and digits. */
export function validKey(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9]{16,64}$/.test(v);
}

/** A new returning secret for this browser. */
export function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The first guest nobody is playing, or -1 when the house is full. */
export function pickFree(taken: Iterable<number>, count: number): number {
  const used = new Set(taken);
  for (let i = 0; i < count; i++) if (!used.has(i)) return i;
  return -1;
}

/** Who reopens the room when the host goes, in order: the remaining guests, lowest first. Every browser works out the same line. */
export function successors(everyone: Iterable<number>, gone: number): number[] {
  return [...new Set(everyone)].filter((i) => i !== gone).sort((a, b) => a - b);
}

// No 0/O or 1/I/L: a code gets read aloud and typed.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A short room code to put in an invite link. */
export function roomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += LETTERS[Math.floor(random() * LETTERS.length)];
  return code;
}

export function validCode(code: string): boolean {
  return /^[A-Z2-9]{6}$/.test(code);
}
