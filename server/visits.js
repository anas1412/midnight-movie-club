import { DurableObject } from 'cloudflare:workers';
import { page } from './visits-page.js';

const DAY = 86400e3, KEEP = 400 * DAY, SILENT = 11 * 60e3, SLACK = 30, FIRST = 330;
const PAGES = 12, WRITES = 40_000, LONGEST = 3000, LISTED = 200;
const DOING = ['house', 'room', 'video', 'youtube', 'share', 'channels', 'mic', 'piano', 'cards', 'drinks', 'food', 'books'];

const origins = (env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const dayOf = (at) => new Date(at).toISOString().slice(0, 10);
const bytes = (text) => new TextEncoder().encode(text);

export function household(address) {
  if (!address.includes(':') || address.includes('.')) return address;
  const [front, back] = address.split('::').map((half) => (half ? half.split(':') : []));
  const full = back ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back] : front;
  return full.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':');
}

export function read(text) {
  let said;
  try { said = JSON.parse(text); } catch { return null; }
  if (!said || !/^[0-9a-f]{32}$/.test(said.page) || typeof said.room !== 'string' || !/^([A-Z2-9]{6})?$/.test(said.room)) return null;
  const spent = {};
  for (const what of DOING) { const s = said.spent?.[what]; if (Number.isInteger(s) && s > 0) spent[what] = s; }
  return { page: said.page, room: said.room, spent, leaving: said.leaving === true, pass: typeof said.pass === 'string' ? said.pass : '' };
}

const plain = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export async function holder(env, pass) {
  const secret = env.VISIT_PASS_SECRET?.trim(), [text, mark] = pass.split('.');
  if (!secret || !text || !mark) return null;
  try {
    const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('HMAC', key, plain(mark), bytes(`visit:${text}`)))) return null;
    const { id, name, until } = JSON.parse(new TextDecoder().decode(plain(text)));
    return Date.now() < until ? { id, name } : null;
  } catch { return null; }
}

async function opens(env, request) {
  const key = env.STATS_KEY ?? '', said = request.headers.get('Authorization') ?? '';
  const [a, b] = await Promise.all([`Bearer ${key}`, said].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s)))));
  return key.length >= 16 && a.every((n, i) => n === b[i]);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), { method } = request, origin = request.headers.get('Origin');
    const book = () => env.VISITS.get(env.VISITS.idFromName('visits'));
    if (url.pathname === '/visit') {
      if (!origin || !origins(env).includes(origin)) return new Response('Origin not allowed', { status: 403 });
      const head = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store' };
      if (method !== 'POST') return new Response('POST only', { status: 405, headers: head });
      const visit = Number(request.headers.get('Content-Length') ?? NaN) <= LONGEST ? read(await request.text()) : null;
      if (!visit) return new Response('Not a visit', { status: 400, headers: head });
      await book().note(household(request.headers.get('CF-Connecting-IP') ?? ''), request.headers.get('User-Agent') ?? '', visit, await holder(env, visit.pass));
      return new Response(null, { status: 204, headers: head });
    }
    if (method !== 'GET') return new Response('GET only', { status: 405 });
    if (url.pathname === '/') return page();
    if (url.pathname === '/report') {
      if (!(await opens(env, request))) return new Response('Wrong key', { status: 401, headers: { 'Cache-Control': 'no-store' } });
      const days = Number(url.searchParams.get('days'));
      return Response.json(await book().report([7, 30, 90].includes(days) ? days : 30), { headers: { 'Cache-Control': 'no-store' } });
    }
    return new Response('Not found', { status: 404 });
  },
};

export class Visits extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, first TEXT, last TEXT) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS spent (day TEXT, visitor TEXT, what TEXT, seconds INTEGER, PRIMARY KEY (day, visitor, what)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS rooms (day TEXT, room TEXT, visitor TEXT, PRIMARY KEY (day, room, visitor)) WITHOUT ROWID;
      DROP TABLE IF EXISTS pages;
      CREATE TABLE IF NOT EXISTS open_pages (page TEXT PRIMARY KEY, visitor TEXT, room TEXT, last INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT, door TEXT, last INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS writes (day TEXT PRIMARY KEY, n INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS salt (value TEXT PRIMARY KEY) WITHOUT ROWID;`);
  }

  all(query, ...args) { return this.sql.exec(query, ...args).toArray(); }
  one(query, ...args) { return this.all(query, ...args)[0]; }

  salt() {
    const kept = this.one('SELECT value FROM salt');
    if (kept) return kept.value;
    const value = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.sql.exec('INSERT INTO salt VALUES (?)', value);
    return value;
  }

  async nameless(...what) {
    const key = await crypto.subtle.importKey('raw', bytes(this.salt()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(what.join('|'))))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async note(address, browser, { page, room, spent, leaving }, member) {
    const visitor = await (member ? this.nameless('member', member.id) : this.nameless('visitor', address, browser)), where = room && (await this.nameless('room', room));
    const now = Date.now(), day = dayOf(now);
    if ((this.one('SELECT n FROM writes WHERE day = ?', day)?.n ?? 0) >= WRITES) return;
    let wrote = 1;
    const write = (query, ...args) => { wrote += this.sql.exec(query, ...args).rowsWritten; };
    const was = this.one('SELECT visitor, last FROM open_pages WHERE page = ?', page);
    if (!was && this.one('SELECT COUNT(*) AS n FROM open_pages WHERE visitor = ? AND last > ?', visitor, now - SILENT).n >= PAGES) return;
    const most = was ? Math.ceil((now - was.last) / 1000) + SLACK : FIRST;

    if (member) {
      if (was && was.visitor !== visitor) this.passBy(was.visitor, day, write);
      write('INSERT OR REPLACE INTO members VALUES (?, ?, ?, ?)', visitor, member.name, member.id.split(':')[0], now);
    }
    write('INSERT INTO visitors VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET last = excluded.last WHERE last <> excluded.last', visitor, day, day);
    write('INSERT OR IGNORE INTO spent VALUES (?, ?, ?, 0)', day, visitor, 'open');
    for (const [what, seconds] of Object.entries(spent)) {
      write('INSERT INTO spent VALUES (?, ?, ?, ?) ON CONFLICT (day, visitor, what) DO UPDATE SET seconds = seconds + excluded.seconds', day, visitor, what, Math.min(seconds, most));
    }
    if (where) write('INSERT OR IGNORE INTO rooms VALUES (?, ?, ?)', day, where, visitor);
    if (leaving) write('DELETE FROM open_pages WHERE page = ?', page);
    else write('INSERT OR REPLACE INTO open_pages VALUES (?, ?, ?, ?)', page, visitor, where, now);
    this.sql.exec('INSERT INTO writes VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = n + excluded.n', day, wrote);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + DAY);
  }

  passBy(visitor, day, write) {
    if (this.one('SELECT first FROM visitors WHERE id = ?', visitor)?.first !== day || this.one('SELECT id FROM members WHERE id = ?', visitor) || this.one("SELECT what FROM spent WHERE visitor = ? AND day = ? AND what <> 'open'", visitor, day)) return;
    write('DELETE FROM visitors WHERE id = ?', visitor);
    write('DELETE FROM spent WHERE visitor = ? AND day = ?', visitor, day);
  }

  members(from, now) {
    const did = Map.groupBy(this.all("SELECT visitor, what, SUM(seconds) AS seconds FROM spent WHERE day >= ? AND what <> 'open' AND visitor IN (SELECT id FROM members) GROUP BY visitor, what ORDER BY seconds DESC", from), (d) => d.visitor);
    const days = new Map(this.all("SELECT visitor, COUNT(*) AS n FROM spent WHERE day >= ? AND what = 'open' GROUP BY visitor", from).map((d) => [d.visitor, d.n]));
    const here = new Set(this.all('SELECT DISTINCT visitor FROM open_pages WHERE last > ?', now - SILENT).map((p) => p.visitor));
    return this.all('SELECT * FROM members WHERE last >= ? ORDER BY last DESC LIMIT ?', Date.parse(from), LISTED).map(({ id, name, door, last }) => ({
      name, door, last, here: here.has(id), days: days.get(id) ?? 0, doing: (did.get(id) ?? []).map(({ what, seconds }) => ({ what, seconds })),
    })).sort((a, b) => b.here - a.here);
  }

  report(days) {
    const now = Date.now(), today = dayOf(now), since = (n) => dayOf(now - (n - 1) * DAY), from = since(days);
    const people = new Map(this.all(`SELECT s.day AS day, COUNT(*) AS people, SUM(v.first = s.day) AS fresh FROM spent s JOIN visitors v ON v.id = s.visitor WHERE s.day >= ? AND s.what = 'open' GROUP BY s.day`, from).map((d) => [d.day, d]));
    const hours = new Map(this.all(`SELECT day, COUNT(*) AS inside, SUM(seconds) AS seconds FROM spent WHERE day >= ? AND what = 'house' GROUP BY day`, from).map((d) => [d.day, d]));
    const rooms = new Map(this.all('SELECT day, COUNT(*) AS rooms, SUM(n > 1) AS shared FROM (SELECT day, room, COUNT(*) AS n FROM rooms WHERE day >= ? GROUP BY day, room) GROUP BY day', from).map((d) => [d.day, d]));
    const list = Array.from({ length: days }, (_, i) => since(days - i)).map((day) => ({
      day, people: people.get(day)?.people ?? 0, fresh: people.get(day)?.fresh ?? 0, inside: hours.get(day)?.inside ?? 0, seconds: hours.get(day)?.seconds ?? 0, rooms: rooms.get(day)?.rooms ?? 0, shared: rooms.get(day)?.shared ?? 0,
    }));
    const active = (n) => this.one('SELECT COUNT(DISTINCT visitor) AS n FROM spent WHERE day >= ?', since(n)).n;
    const inside = this.one(`SELECT COUNT(DISTINCT visitor) AS people, COUNT(DISTINCT NULLIF(room, '')) AS rooms FROM open_pages WHERE last > ?`, now - SILENT);
    return {
      now: inside, today: active(1), week: active(7), month: active(30), ever: this.one('SELECT COUNT(*) AS n FROM visitors').n,
      span: { people: active(days), back: this.one(`SELECT COUNT(*) AS n FROM (SELECT visitor FROM spent WHERE day >= ? AND what = 'open' GROUP BY visitor HAVING COUNT(*) > 1)`, from).n },
      days: list,
      doing: this.all(`SELECT what, COUNT(DISTINCT visitor) AS people, SUM(seconds) AS seconds FROM spent WHERE day >= ? AND what <> 'open' GROUP BY what ORDER BY seconds DESC`, from),
      members: this.members(from, now),
      full: (this.one('SELECT n FROM writes WHERE day = ?', today)?.n ?? 0) >= WRITES,
    };
  }

  async alarm() {
    const now = Date.now(), old = dayOf(now - KEEP);
    this.sql.exec('DELETE FROM open_pages WHERE last < ?', now - DAY);
    this.sql.exec('DELETE FROM writes WHERE day < ?', dayOf(now - DAY));
    this.sql.exec('DELETE FROM spent WHERE day < ?', old);
    this.sql.exec('DELETE FROM rooms WHERE day < ?', old);
    this.sql.exec('DELETE FROM visitors WHERE last < ?', old);
    this.sql.exec('DELETE FROM members WHERE last < ?', Date.parse(old));
    await this.ctx.storage.setAlarm(now + DAY);
  }
}
