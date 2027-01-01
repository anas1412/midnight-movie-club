import { isDealt, isTable, type Dealt, type Table } from '../play/cards';
import { ASKS, isWheel, SPOTS, type Wheel } from '../play/wheel';
import { isSlots, MACHINES, PULLS, STAKES, type Slots } from '../play/reels';
import { isDart, isMatch, ORDERS, type Match } from '../play/legs';
import { ASKS as CHESS_ASKS, isMatch as isChess, type Match as ChessMatch } from '../play/chessmatch';
import { MOST_PACKED } from '../play/chess';
import { isDish, isId, isSpread, type Dish, type Spread } from '../play/spread';
export interface GuestState {
  i: number;
  x: number; z: number; yaw: number;
  seat: number;
  gy: number; gp: number;
  y: number;
  j?: number;
  e?: number; et?: number;
  d?: number;
  h?: number[];
  w?: number[];
  a?: number;
  o?: number[];
  k?: number[];
}

export const PROTOCOL = 54;

export const NAME_LIMIT = 14;

export const ABOUT_LIMIT = 40;

function cleanLine(raw: unknown, most: number): string {
  if (typeof raw !== 'string') return '';
  const line = raw.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/gu, '').trim();
  return [...line].slice(0, most).join('').trim();
}
export const cleanName = (raw: unknown): string => cleanLine(raw, NAME_LIMIT);
export const cleanAbout = (raw: unknown): string => cleanLine(raw, ABOUT_LIMIT);
const isAbout = (v: unknown): v is string => typeof v === 'string' && v.length <= ABOUT_LIMIT * 2 && cleanAbout(v) === v;

export interface KeptOut { k: string; name: string; mark: string }
export const MOST_KEPT_OUT = 32;
export const validMark = (v: unknown): v is string => typeof v === 'string' && /^([0-9a-f]{24})?$/.test(v);
const areKeptOut = (v: unknown): v is KeptOut[] => Array.isArray(v) && v.length <= MOST_KEPT_OUT && v.every((o) => typeof o === 'object' && o !== null && validKey(o.k) && validName(o.name) && validMark(o.mark));

export const validName = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= NAME_LIMIT * 2 && cleanName(v) === v;

export interface Clip {
  id: string;
  kind: 'youtube' | 'link' | 'film';
  ref: string;
  title: string;
  by: number;
  from: number;
}

export interface Reel {
  clip: Clip;
  at: number; t: number;
  rate: number;
  paused: boolean; hold: boolean;
  again: boolean;
  mark: number;
  live: boolean;
  long: number;
  run: number;
  words: string;
  shifts: [string, number][];
}

export type Ask =
  | { do: 'add'; clip: Clip }
  | { do: 'drop'; id: string }
  | { do: 'play' } | { do: 'pause' } | { do: 'stop' } | { do: 'next' }
  | { do: 'seek'; at: number }
  | { do: 'rate'; rate: number }
  | { do: 'repeat'; on: boolean }
  | { do: 'give'; to: number }
  | { do: 'words'; id: string; ref: string }
  | { do: 'shift'; id: string; code: string; by: number };

export type Message =
  | { t: 'hello'; v?: number; taken: number[] }
  | { t: 'pick'; v?: number; i: number; k: string; name: string }
  | { t: 'mismatch' }
  | { t: 'welcome'; you: number; taken: number[]; sharing: number; host: number; lock: boolean; open: boolean; show: boolean; channel: number; ids: [number, string][]; names: [number, string][]; studio: string; media: [number, string][]; about: string; out: KeptOut[]; code: string; room: string; line: number[] }
  | { t: 'full' }
  | { t: 'stale' }
  | { t: 'moved'; code: string }
  | { t: 'out' }
  | { t: 'keepout'; out: KeptOut[] }
  | { t: 'state'; s: GuestState }
  | { t: 'join'; i: number; id: string; name: string }
  | { t: 'leave'; i: number }
  | { t: 'swap'; from: number; to: number }
  | { t: 'handover'; to: number }
  | { t: 'line'; line: number[] }
  | { t: 'marks'; marks: [number, string][] }
  | { t: 'ready'; n: number }
  | { t: 'follow'; k: string; name: string; id: string }
  | { t: 'lost' }
  | { t: 'here' }
  | { t: 'still' }
  | { t: 'taken'; studio: string }
  | { t: 'share'; on: boolean; by: number }
  | { t: 'media'; by: number; id: string }
  | { t: 'chat'; by: number; text: string }
  | { t: 'show'; on: boolean }
  | { t: 'notes'; by: number; n: [number, number, number][] }
  | { t: 'dealt'; dealt: Dealt }
  | { t: 'table'; table: Table }
  | { t: 'bet'; what: number; spot: number }
  | { t: 'wheel'; wheel: Wheel }
  | { t: 'dart'; what: number; x: number; y: number }
  | { t: 'darts'; match: Match }
  | { t: 'chessmove'; what: number; spot: number }
  | { t: 'chess'; match: ChessMatch }
  | { t: 'pull'; nth: number; what: number; spot: number }
  | { t: 'slots'; nth: number; slots: Slots }
  | { t: 'lay'; dish: Dish }
  | { t: 'lift'; id: number }
  | { t: 'spread'; spread: Spread }
  | { t: 'feed' }
  | { t: 'fed'; by: number }
  | { t: 'channel'; i: number }
  | { t: 'lock'; on: boolean }
  | { t: 'open'; on: boolean; about: string }
  | { t: 'over' }
  | { t: 'reel'; reel: Reel | null; next: Clip[]; h: number }
  | { t: 'ask'; ask: Ask }
  | { t: 'cue'; mark: number; ok: boolean }
  | { t: 'ping'; c: number }
  | { t: 'pong'; c: number; h: number };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const address = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;
const studioName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{32}$/.test(v);
const mediaId = (v: unknown): v is string => typeof v === 'string' && /^([A-Za-z0-9_-]{8,80}\.[A-Za-z0-9_-]{32})?$/.test(v);
const index = (v: unknown): v is number => num(v) && Number.isInteger(v) && v >= -1 && v < 64;
const places = (v: unknown): v is number[] => Array.isArray(v) && v.length < 64 && v.every((i) => index(i) && i >= 0);

const isBandit = (v: unknown): v is number => index(v) && v >= 0 && v < MACHINES;
const some = (v: unknown, max: number): v is number => num(v) && v >= 0 && v <= max;
const AGES = 1e9;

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

export function isMessage(v: unknown): v is Message {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Record<string, unknown>;
  switch (m.t) {
    case 'full': case 'stale': case 'out': case 'mismatch': case 'over': case 'lost': case 'here': case 'still': return true;
    case 'hello': return Array.isArray(m.taken) && m.taken.length < 64 && m.taken.every((n) => index(n) && n >= 0);
    case 'leave': return index(m.i) && m.i >= 0;
    case 'pick': return index(m.i) && m.i >= 0 && validKey(m.k) && validName(m.name);
    case 'handover': return index(m.to) && m.to >= 0;
    case 'line': return places(m.line);
    case 'marks': return Array.isArray(m.marks) && m.marks.length < 64 && m.marks.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && validMark(p[1]));
    case 'ready': return index(m.n) && m.n >= 0;
    case 'follow': return validKey(m.k) && validName(m.name) && address(m.id);
    case 'taken': return studioName(m.studio);
    case 'swap': return index(m.from) && m.from >= 0 && index(m.to) && m.to >= 0;
    case 'join': return index(m.i) && m.i >= 0 && address(m.id) && validName(m.name);
    case 'share': return typeof m.on === 'boolean' && index(m.by) && m.by >= 0;
    case 'media': return index(m.by) && m.by >= 0 && mediaId(m.id);
    case 'lock': case 'show': return typeof m.on === 'boolean';
    case 'open': return typeof m.on === 'boolean' && isAbout(m.about);
    case 'moved': return typeof m.code === 'string' && validCode(m.code);
    case 'keepout': return areKeptOut(m.out);
    case 'channel': return index(m.i) && m.i >= 0;
    case 'reel': return (m.reel === null || isReel(m.reel)) && Array.isArray(m.next) && m.next.length <= 64 && m.next.every(isClip) && num(m.h);
    case 'ask': return isAsk(m.ask);
    case 'notes': return index(m.by) && m.by >= 0 && Array.isArray(m.n) && m.n.length > 0 && m.n.length <= 32
      && m.n.every((p) => Array.isArray(p) && p.length === 3 && num(p[0]) && Number.isInteger(p[0]) && p[0] >= 21 && p[0] <= 108 && some(p[1], 1) && some(p[2], 1000));
    case 'dealt': return isDealt(m.dealt);
    case 'table': return isTable(m.table);
    case 'bet': return index(m.what) && m.what >= 0 && m.what < ASKS.length && some(m.spot, SPOTS.length - 1) && Number.isInteger(m.spot);
    case 'wheel': return isWheel(m.wheel);
    case 'dart': return index(m.what) && m.what >= 0 && m.what < ORDERS.length && isDart(m);
    case 'darts': return isMatch(m.match);
    case 'chessmove': return index(m.what) && m.what >= 0 && m.what < CHESS_ASKS.length && num(m.spot) && Number.isInteger(m.spot) && m.spot >= 0 && m.spot <= MOST_PACKED;
    case 'chess': return isChess(m.match);
    case 'pull': return isBandit(m.nth) && index(m.what) && m.what >= 0 && m.what < PULLS.length && some(m.spot, STAKES.length - 1) && Number.isInteger(m.spot);
    case 'slots': return isBandit(m.nth) && isSlots(m.slots);
    case 'lay': return isDish(m.dish);
    case 'lift': return isId(m.id);
    case 'spread': return isSpread(m.spread);
    case 'feed': return true;
    case 'fed': return index(m.by) && m.by >= 0;
    case 'cue': return some(m.mark, AGES) && typeof m.ok === 'boolean';
    case 'ping': return num(m.c);
    case 'pong': return num(m.c) && num(m.h);
    case 'chat': return index(m.by) && m.by >= 0 && typeof m.text === 'string' && m.text.length > 0 && m.text.length <= 200;
    case 'welcome': return index(m.you) && m.you >= 0 && index(m.sharing) && index(m.host) && m.host >= 0 && places(m.line) && typeof m.lock === 'boolean' && typeof m.open === 'boolean' && typeof m.show === 'boolean' && index(m.channel) && m.channel >= 0
      && Array.isArray(m.ids) && m.ids.length < 64 && m.ids.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && address(p[1]))
      && Array.isArray(m.names) && m.names.length < 64 && m.names.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && validName(p[1]))
      && [m.code, m.room].every((c) => typeof c === 'string' && validCode(c)) && isAbout(m.about) && areKeptOut(m.out) && studioName(m.studio) && Array.isArray(m.media) && m.media.length < 64 && m.media.every((p) => Array.isArray(p) && p.length === 2 && index(p[0]) && p[0] >= 0 && mediaId(p[1])) && Array.isArray(m.taken) && m.taken.length < 64 && m.taken.every((n) => index(n) && n >= 0);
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

export function validKey(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9]{16,64}$/.test(v);
}

export function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function pickFree(taken: Iterable<number>, count: number): number {
  const used = new Set(taken);
  for (let i = 0; i < count; i++) if (!used.has(i)) return i;
  return -1;
}

export function successors(everyone: Iterable<number>, gone: number): number[] {
  return [...new Set(everyone)].filter((i) => i !== gone).sort((a, b) => a - b);
}

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function roomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += LETTERS[Math.floor(random() * LETTERS.length)];
  return code;
}

export function validCode(code: string): boolean {
  return /^[A-Z2-9]{6}$/.test(code);
}
