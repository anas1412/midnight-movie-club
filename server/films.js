// Keeps the films people put on from their own computers, as a Cloudflare Worker: the pieces lie in
// an R2 bucket, and one Durable Object keeps the books on them. Separate from the broker (worker.js),
// so that nothing about films can take the rooms down.
//
// The sharer's browser cuts its film into pieces and sends them up; everybody in the room, the
// sharer too, plays them from here. A film's name is long and random and told only to its room.
// A film goes when its sharer's browser says so, and otherwise KEEP after anybody last sent or wanted it.
//
//   GET    /room                how many bytes are free, for a sharer deciding on a quality
//   POST   /probe               takes some bytes and forgets them: how fast is this line?
//   POST   /films  {size}       a new film of at most `size` bytes: { id, key }; `key` is for its sharer alone
//   PUT    /films/<id>          one piece, named by X-Name, with X-Key. One address for all, so that the
//                               browser asks leave (OPTIONS) once and not for each piece
//   DELETE /films/<id>          with X-Key
//   POST   /films/<id>          it is still wanted: a room has it on, or in line
//   GET    /films/<id>/<name>   a piece
//
// The storage is free up to 10 GB, a million writes and ten million reads a month. The books refuse
// whatever would go past the first two; reads are held far below the third by the Workers Free plan,
// which answers 100,000 requests a day.
//
// Settings (films.jsonc "vars"): ALLOWED_ORIGINS, as in worker.js.

import { DurableObject } from 'cloudflare:workers';

const GB = 1e9;
/** All films together, one film, and one piece. */
const HOUSE = 9 * GB, FILM = 4.5 * GB, PIECE = 90e6;
/** How many films one address may have here at once, and how many pieces may be written in a month. */
const EACH = 4, WRITES = 900_000;
/** Milliseconds a film is kept after the last word of it (a room gives one every five minutes), and between two looks for films to throw out. */
const KEEP = 1800e3, SWEEP = 600e3;

const ID = /^[a-z0-9]{32}$/;
const NAME = /^(?:list\.m3u8|film\.json|init\.m4s|seg-\d{1,5}\.m4s|subs-\d{1,2}\.json)$/;
const TYPES = { m3u8: 'application/vnd.apple.mpegurl', json: 'application/json', m4s: 'video/mp4' };
/** Written again and again while the film comes in; the rest never changes once it is there. */
const CHANGES = /^(?:list\.m3u8|film\.json)$/;

const origins = (env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const allows = (env, origin) => { const list = origins(env); return list.length === 0 || (origin !== null && list.includes(origin)); };
const random = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** An address as the books know it: not the address itself. */
const nameless = async (address) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`films ${address}`)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin'), { method } = request;
    if (!allows(env, origin)) return new Response('Origin not allowed', { status: 403 });
    const head = { 'Cache-Control': 'no-store', ...(origin && { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }) };
    const no = (status, why) => Response.json({ why }, { status, headers: head });
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'X-Key, X-Name, Content-Type', 'Access-Control-Max-Age': '7200' } });
    const books = () => env.BOOKS.get(env.BOOKS.idFromName('books'));

    if (method === 'GET' && url.pathname === '/room') return Response.json(await books().room(), { headers: head });
    if (method === 'POST' && url.pathname === '/probe') {
      if (!(Number(request.headers.get('Content-Length')) <= 8e6)) return no(413, 'too much');
      // Read to the end: only then has it all arrived.
      if (request.body) await request.body.pipeTo(new WritableStream());
      return Response.json({ ok: true }, { headers: head });
    }
    if (method === 'POST' && url.pathname === '/films') {
      const size = (await request.json().catch(() => null))?.size;
      if (!Number.isFinite(size) || size <= 0 || size > FILM) return no(400, 'size');
      const film = await books().open(Math.ceil(size), await nameless(request.headers.get('CF-Connecting-IP') ?? ''));
      return film.why ? no(507, film.why) : Response.json(film, { headers: head });
    }

    const [, films, id, name, ...rest] = url.pathname.split('/');
    if (films !== 'films' || !ID.test(id ?? '') || rest.length) return no(404, 'nothing here');
    if (method === 'GET') {
      if (!NAME.test(name ?? '')) return no(404, 'nothing here');
      const piece = await env.FILMS.get(`${id}/${name}`);
      if (!piece) return no(404, 'not there yet');
      return new Response(piece.body, { headers: { ...head, 'Content-Type': TYPES[name.split('.').pop()], 'Content-Length': String(piece.size), ...(!CHANGES.test(name) && { 'Cache-Control': 'private, max-age=43200, immutable' }) } });
    }
    if (name !== undefined) return no(404, 'nothing here');
    const key = request.headers.get('X-Key') ?? '';
    if (method === 'POST') return (await books().want(id)) ? Response.json({ ok: true }, { headers: head }) : no(404, 'nothing here');
    if (method === 'DELETE') return (await books().close(id, key)) ? Response.json({ ok: true }, { headers: head }) : no(403, 'not yours');
    if (method === 'PUT') {
      const as = request.headers.get('X-Name') ?? '', size = Number(request.headers.get('Content-Length') ?? NaN);
      if (!NAME.test(as)) return no(400, 'name');
      if (!(size > 0 && size <= PIECE) || !request.body) return no(413, 'size');
      const why = await books().take(id, key, as, size);
      if (why) return no(why === 'not yours' ? 403 : 507, why);
      await env.FILMS.put(`${id}/${as}`, request.body);
      return Response.json({ ok: true }, { headers: head });
    }
    return no(405, 'method');
  },
};

/** What is in the bucket: which films, whose, how large, since when. It alone lets a piece in, so the free storage cannot run over. */
export class Books extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS films (id TEXT PRIMARY KEY, key TEXT, who TEXT, size INTEGER, touched INTEGER);
      CREATE TABLE IF NOT EXISTS pieces (film TEXT, name TEXT, size INTEGER, PRIMARY KEY (film, name)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS months (month TEXT PRIMARY KEY, writes INTEGER);`);
  }

  one(query, ...args) { return this.sql.exec(query, ...args).toArray()[0]; }
  /** A film counts with all it asked for: the rest of it is on its way. */
  get used() { return this.one('SELECT COALESCE(SUM(size), 0) AS n FROM films').n; }
  get month() { return new Date().toISOString().slice(0, 7); }

  room() { return { free: Math.max(0, Math.min(FILM, HOUSE - this.used)) }; }

  async open(size, who) {
    await this.sweep();
    if (this.used + size > HOUSE) return { why: 'full' };
    if (this.one('SELECT COUNT(*) AS n FROM films WHERE who = ?', who).n >= EACH) return { why: 'many' };
    if ((this.one('SELECT writes FROM months WHERE month = ?', this.month)?.writes ?? 0) >= WRITES) return { why: 'month' };
    const id = random(), key = random();
    this.sql.exec('INSERT INTO films VALUES (?, ?, ?, ?, ?)', id, key, who, size, Date.now());
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
    return { id, key };
  }

  /** Lets piece `name` of film `id` in, or says why not. */
  take(id, key, name, size) {
    const film = this.one('SELECT key, size FROM films WHERE id = ?', id);
    if (!film || film.key !== key) return 'not yours';
    const others = this.one('SELECT COALESCE(SUM(size), 0) AS n FROM pieces WHERE film = ? AND name <> ?', id, name).n;
    if (others + size > film.size) return 'larger than it said';
    if ((this.one('SELECT writes FROM months WHERE month = ?', this.month)?.writes ?? 0) >= WRITES) return 'month';
    this.sql.exec('INSERT OR REPLACE INTO pieces VALUES (?, ?, ?)', id, name, size);
    this.sql.exec('UPDATE films SET touched = ? WHERE id = ?', Date.now(), id);
    this.sql.exec('INSERT INTO months VALUES (?, 1) ON CONFLICT (month) DO UPDATE SET writes = writes + 1', this.month);
    return '';
  }

  want(id) {
    return this.sql.exec('UPDATE films SET touched = ? WHERE id = ?', Date.now(), id).rowsWritten > 0;
  }

  async close(id, key) {
    const film = this.one('SELECT key FROM films WHERE id = ?', id);
    if (!film) return true;
    if (film.key !== key) return false;
    await this.drop(id);
    return true;
  }

  async drop(id) {
    const names = this.sql.exec('SELECT name FROM pieces WHERE film = ?', id).toArray().map((p) => `${id}/${p.name}`);
    // Out of the bucket first: what the books forget would lie there for good.
    for (let i = 0; i < names.length; i += 1000) await this.env.FILMS.delete(names.slice(i, i + 1000));
    this.sql.exec('DELETE FROM pieces WHERE film = ?', id);
    this.sql.exec('DELETE FROM films WHERE id = ?', id);
  }

  async sweep() {
    for (const { id } of this.sql.exec('SELECT id FROM films WHERE touched < ?', Date.now() - KEEP).toArray()) await this.drop(id);
  }

  async alarm() {
    await this.sweep();
    if (this.one('SELECT COUNT(*) AS n FROM films').n) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
  }
}
