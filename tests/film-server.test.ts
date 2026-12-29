import live from '../server/films.jsonc?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeBucket, FakeStorage, only } from './fake-worker';

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server, Books } = await import('../server/films.js');

const HOME = 'https://club.test', GB = 1e9, MINUTE = 60_000;
interface Film { id: string; key: string }
let bucket: FakeBucket, storage: FakeStorage, env: Record<string, unknown>, books: { alarm(): Promise<void> };
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10), toFake: ['Date'] });
  bucket = new FakeBucket(); storage = new FakeStorage();
  env = { ALLOWED_ORIGINS: `${HOME}, https://other.test`, FILMS: bucket };
  books = new Books({ storage }, env);
  env.BOOKS = only(books);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, headers: Record<string, string> = {}, body?: string | Uint8Array): Promise<Response> =>
  server.fetch(new Request(`https://films.test${path}`, { method, headers: { Origin: HOME, ...(body !== undefined && { 'Content-Length': String(body.length) }), ...headers }, body: body as BodyInit }), env);
const ask = (size: unknown, ip = '1.1.1.1'): Promise<Response> => call('POST', '/films', { 'CF-Connecting-IP': ip }, JSON.stringify({ size }));
const open = async (size: number, ip?: string): Promise<Film> => { const res = await ask(size, ip); expect(res.status).toBe(200); return res.json() as Promise<Film>; };
const put = (f: Film, name: string, body: string | Uint8Array, headers: Record<string, string> = {}): Promise<Response> => call('PUT', `/films/${f.id}`, { 'X-Key': f.key, 'X-Name': name, ...headers }, body);
const why = async (res: Response): Promise<[number, string]> => [res.status, ((await res.json()) as { why: string }).why];
const free = async (): Promise<number> => ((await (await call('GET', '/room')).json()) as { free: number }).free;
const later = (ms: number): void => { vi.setSystemTime(Date.now() + ms); };

describe('the store of films as it goes live', () => {
  it('lets in the game from each of its addresses, and from no other', async () => {
    env.ALLOWED_ORIGINS = JSON.parse(live).vars.ALLOWED_ORIGINS;
    for (const origin of ['https://www.midnightmovie.club', 'https://midnightmovie.club', 'https://midnight-movie-club.vercel.app']) expect((await call('GET', '/room', { Origin: origin })).status, origin).toBe(200);
    expect((await call('GET', '/room', { Origin: 'https://evil.test' })).status).toBe(403);
  });
});

describe('the store of films', () => {
  it('answers only pages it knows, and names the one that asked', async () => {
    for (const origin of ['https://evil.test', 'https://club.test.evil.test', '']) expect((await call('GET', '/room', { Origin: origin })).status, origin).toBe(403);
    expect((await server.fetch(new Request('https://films.test/room'), env)).status).toBe(403);
    const res = await call('GET', '/room', { Origin: 'https://other.test' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://other.test');
    expect(res.headers.get('Vary')).toBe('Origin');
  });
  it('tells a browser beforehand what it may send', async () => {
    const res = await call('OPTIONS', '/films');
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST, PUT, DELETE');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Key');
  });
  it('gives back each piece as it was sent, of its own kind, for good unless it is one that changes', async () => {
    const f = await open(1000);
    expect(f.id).toMatch(/^[a-z0-9]{32}$/); expect(f.key).toMatch(/^[a-z0-9]{32}$/); expect(f.key).not.toBe(f.id);
    for (const [name, type, kept] of [['seg-1.m4s', 'video/mp4', true], ['init.m4s', 'video/mp4', true], ['subs-0.json', 'application/json', true], ['list.m3u8', 'application/vnd.apple.mpegurl', false], ['film.json', 'application/json', false]] as const) {
      expect((await put(f, name, name)).status).toBe(200);
      const back = await call('GET', `/films/${f.id}/${name}`);
      expect(await back.text()).toBe(name);
      expect(back.headers.get('Content-Type')).toBe(type);
      expect(back.headers.get('Cache-Control')).toBe(kept ? 'private, max-age=43200, immutable' : 'no-store');
    }
    expect((await call('GET', `/films/${f.id}/seg-2.m4s`)).status).toBe(404);
  });
  it('lets nobody without its key add to a film or take it away', async () => {
    const f = await open(1000), thief = { ...f, key: 'x'.repeat(32) };
    await put(f, 'seg-1.m4s', 'mine');
    expect(await why(await put(thief, 'seg-1.m4s', 'theirs'))).toEqual([403, 'not yours']);
    expect(await why(await call('DELETE', `/films/${f.id}`, { 'X-Key': thief.key }))).toEqual([403, 'not yours']);
    expect(await (await call('GET', `/films/${f.id}/seg-1.m4s`)).text()).toBe('mine');
    expect((await call('DELETE', `/films/${f.id}`, { 'X-Key': f.key })).status).toBe(200);
    expect(bucket.held.size).toBe(0);
  });
  it('takes no strange names, empty pieces or larger ones than it can pass on', async () => {
    const f = await open(4 * GB);
    for (const name of ['../seg-1.m4s', 'seg-1.m4s/..', 'seg-123456.m4s', 'x.html', '']) expect((await put(f, name, 'x')).status, name).toBe(400);
    expect((await put(f, 'seg-1.m4s', 'x', { 'Content-Length': '0' })).status).toBe(413);
    expect((await put(f, 'seg-1.m4s', 'x', { 'Content-Length': '90000000' })).status).toBe(200);
    expect((await put(f, 'seg-1.m4s', 'x', { 'Content-Length': '90000001' })).status).toBe(413);
    expect((await put(f, 'seg-1.m4s', 'x', { 'Content-Length': 'lots' })).status).toBe(413);
    expect((await call('GET', `/films/${f.id}/x.html`)).status).toBe(404);
    expect((await call('GET', `/films/${f.id}/seg-1.m4s/more`)).status).toBe(404);
    expect((await call('GET', '/films/short/seg-1.m4s')).status).toBe(404);
    expect((await call('PATCH', `/films/${f.id}`)).status).toBe(405);
  });
  it('holds a film to the size it asked for, a piece sent again counting once', async () => {
    const f = await open(10);
    expect((await put(f, 'seg-1.m4s', '123456')).status).toBe(200);
    expect((await put(f, 'seg-1.m4s', '1234567')).status).toBe(200);
    expect(await why(await put(f, 'seg-2.m4s', '1234'))).toEqual([507, 'larger than it said']);
    expect((await put(f, 'seg-2.m4s', '123')).status).toBe(200);
  });
  it('refuses a film of no size, or larger than any may be', async () => {
    for (const size of [0, -1, '5', null, 4.5 * GB + 1]) expect((await ask(size)).status, String(size)).toBe(400);
    expect((await call('POST', '/films', {}, 'not json')).status).toBe(400);
    expect((await ask(4.5 * GB)).status).toBe(200);
  });
  it('never promises more than the free nine gigabytes, and says how much is left', async () => {
    expect(await free()).toBe(4.5 * GB);
    await open(4 * GB, 'a'); await open(4 * GB, 'b');
    expect(await free()).toBe(1 * GB);
    expect(await why(await ask(1 * GB + 1, 'c'))).toEqual([507, 'full']);
    const last = await open(1 * GB, 'c');
    expect(await free()).toBe(0);
    await call('DELETE', `/films/${last.id}`, { 'X-Key': last.key });
    expect(await free()).toBe(1 * GB);
  });
  it('keeps four films at most for one person, and never notes their address', async () => {
    for (let i = 0; i < 4; i++) await open(1000, '9.9.9.9');
    expect(await why(await ask(1000, '9.9.9.9'))).toEqual([507, 'many']);
    await open(1000, '9.9.9.8');
    const who = storage.sql.exec('SELECT who FROM films').toArray() as unknown as { who: string }[];
    expect(new Set(who.map((w) => w.who)).size).toBe(2);
    for (const w of who) { expect(w.who).toMatch(/^[0-9a-f]{24}$/); expect(w.who).not.toContain('9.9.9'); }
  });
  it('stops short of the month\'s free writes, and starts afresh with the next month', async () => {
    const f = await open(1000);
    await put(f, 'seg-1.m4s', 'x');
    storage.sql.exec('UPDATE months SET writes = ?', 899_999);
    expect((await put(f, 'seg-2.m4s', 'x')).status).toBe(200);
    expect(await why(await put(f, 'seg-3.m4s', 'x'))).toEqual([507, 'month']);
    expect(await why(await ask(1000, 'b'))).toEqual([507, 'month']);
    vi.setSystemTime(Date.UTC(2027, 1, 1));
    expect((await put(f, 'seg-3.m4s', 'x')).status).toBe(200);
  });
  it('throws a film out, pieces and all, half an hour after anyone last wanted it', async () => {
    const [left, wanted, growing] = [await open(1000), await open(1000), await open(1000)];
    for (const f of [left, wanted, growing]) await put(f, 'seg-1.m4s', 'x');
    later(29 * MINUTE);
    expect((await call('POST', `/films/${wanted.id}`)).status).toBe(200);
    await put(growing, 'seg-2.m4s', 'x');
    await books.alarm();
    expect(bucket.held.size).toBe(4);
    later(2 * MINUTE);
    await books.alarm();
    expect([...bucket.held.keys()].some((k) => k.startsWith(left.id))).toBe(false);
    expect(bucket.held.size).toBe(3);
    expect((await call('POST', `/films/${left.id}`)).status).toBe(404);
    expect((await call('GET', `/films/${wanted.id}/seg-1.m4s`)).status).toBe(200);
  });
  it('keeps looking for films to throw out while it has any, and rests once it has none', async () => {
    const f = await open(1000);
    expect(storage.alarm).toBe(Date.now() + 10 * MINUTE);
    storage.alarm = null; await books.alarm();
    expect(storage.alarm).toBe(Date.now() + 10 * MINUTE);
    await call('DELETE', `/films/${f.id}`, { 'X-Key': f.key });
    storage.alarm = null; await books.alarm();
    expect(storage.alarm).toBeNull();
  });
  it('throws out a long film a thousand pieces at a time', async () => {
    const f = await open(GB);
    for (let i = 0; i < 1500; i++) { storage.sql.exec('INSERT INTO pieces VALUES (?, ?, ?)', f.id, `seg-${i}.m4s`, 1); bucket.held.set(`${f.id}/seg-${i}.m4s`, new Uint8Array(1)); }
    await call('DELETE', `/films/${f.id}`, { 'X-Key': f.key });
    expect(bucket.held.size).toBe(0);
  });
  it('takes a trial piece to time the line by, but no more than eight megabytes', async () => {
    expect((await call('POST', '/probe', {}, new Uint8Array(1000))).status).toBe(200);
    expect((await call('POST', '/probe', { 'Content-Length': '8000001' }, 'x')).status).toBe(413);
    expect(bucket.held.size).toBe(0);
  });
});

it('forgets the pieces of a film along with it, so that its room is free again', async () => {
  await open(4.5 * GB, '2.2.2.2'); const before = await free(), f = await open(5000); await put(f, 'seg-1.m4s', 'x'.repeat(100)); expect(await free()).toBeLessThan(before);
  await call('DELETE', `/films/${f.id}`, { 'X-Key': f.key }); expect(await free()).toBe(before); expect(storage.sql.exec('SELECT * FROM pieces').toArray()).toEqual([]);
});
