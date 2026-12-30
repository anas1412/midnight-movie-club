import live from '../server/visits.jsonc?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage, only } from './fake-worker';
import { visitPass } from '../api/_user.mjs';

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server, Visits, holder, household, read } = await import('../server/visits.js');

const HOME = 'https://club.test', KEY = 'a key nobody can guess', SHARED = 'known to the page and the counter', MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
interface Day { day: string; people: number; fresh: number; inside: number; seconds: number; rooms: number; shared: number }
interface Report { now: { people: number; rooms: number }; today: number; week: number; month: number; ever: number; span: { people: number; back: number }; days: Day[]; doing: { what: string; people: number; seconds: number }[]; members: { name: string; door: string; last: number; here: boolean; days: number; doing: { what: string; seconds: number }[] }[]; full: boolean }
let storage: FakeStorage, env: Record<string, unknown>, book: { alarm(): Promise<void>; one(q: string, ...a: unknown[]): Record<string, unknown>; all(q: string, ...a: unknown[]): Record<string, unknown>[] };
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10, 12), toFake: ['Date'] });
  storage = new FakeStorage(); env = { ALLOWED_ORIGINS: `${HOME}, https://other.test`, STATS_KEY: KEY, VISIT_PASS_SECRET: SHARED };
  book = new Visits({ storage }, env); env.VISITS = only(book);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

const later = (ms: number): void => { vi.setSystemTime(Date.now() + ms); };
const get = (path: string, headers: Record<string, string> = {}, method = 'GET'): Promise<Response> => server.fetch(new Request(`https://visits.test${path}`, { method, headers }), env);
const post = (body: string, headers: Record<string, string> = {}): Promise<Response> => server.fetch(new Request('https://visits.test/visit', { method: 'POST', body, headers: { Origin: HOME, 'Content-Length': String(body.length), ...headers } }), env);
const sheet = (n: number): string => n.toString(16).padStart(32, '0');
const visit = async (who: number, more: object = {}, page = who): Promise<void> => { expect((await post(JSON.stringify({ page: sheet(page), room: '', spent: {}, leaving: false, ...more }), { 'CF-Connecting-IP': `9.9.9.${who}`, 'User-Agent': 'Firefox' })).status).toBe(204); };
const passOf = (id: string, name: string, secret = SHARED): string => { vi.stubEnv('VISIT_PASS_SECRET', secret); return visitPass({ id, name })!; };
const report = async (days = 30): Promise<Report> => { const res = await get(`/report?days=${days}`, { Authorization: `Bearer ${KEY}` }); expect(res.status).toBe(200); return res.json() as Promise<Report>; };
const spent = async (what: string): Promise<number> => (await report()).doing.find((d) => d.what === what)?.seconds ?? 0;

describe('the door of the visits', () => {
  it('takes visits from each address of the game as it goes live, and from no other', async () => {
    env.ALLOWED_ORIGINS = JSON.parse(live).vars.ALLOWED_ORIGINS;
    const body = JSON.stringify({ page: sheet(1), room: '' });
    for (const Origin of ['https://www.midnightmovie.club', 'https://midnightmovie.club', 'https://midnight-movie-club.vercel.app']) { const res = await post(body, { Origin }); expect(res.status).toBe(204); expect(res.headers.get('Access-Control-Allow-Origin')).toBe(Origin); }
    for (const Origin of ['https://evil.test', '']) expect((await post(body, { Origin })).status).toBe(403);
    env.ALLOWED_ORIGINS = ''; expect((await post(body)).status).toBe(403); expect((await report()).ever).toBe(1);
  });
  it('refuses what is no visit, or far too long', async () => {
    for (const body of ['', 'nonsense', 'null', '{}', JSON.stringify({ page: 'x', room: '' }), JSON.stringify({ page: sheet(1), room: 'abc234' }), JSON.stringify({ page: sheet(1), room: 7 }), JSON.stringify({ page: sheet(1), room: '', more: 'x'.repeat(2000) })]) expect((await post(body)).status, body.slice(0, 40)).toBe(400);
    expect((await get('/visit', { Origin: HOME })).status).toBe(405); expect((await report()).ever).toBe(0);
  });
  it('shows the numbers to whoever has the key and to nobody else', async () => {
    for (const Authorization of ['', 'Bearer ', `Bearer ${KEY}x`, KEY]) expect((await get('/report', { Authorization })).status).toBe(401);
    expect((await get('/report', { Authorization: `Bearer ${KEY}` })).status).toBe(200);
    for (const key of [undefined, '', 'short']) { env.STATS_KEY = key; expect((await get('/report', { Authorization: `Bearer ${key ?? ''}` })).status).toBe(401); }
  });
  it('gives out a page that holds no numbers and runs no script but its own', async () => {
    await visit(1);
    const res = await get('/'), html = await res.text(), nonce = /script-src 'nonce-([^']+)'/.exec(res.headers.get('Content-Security-Policy')!)![1];
    expect(html).toContain(`<script nonce="${nonce}">`); expect(html).not.toContain(KEY); expect(await (await get('/')).text()).not.toContain(nonce);
    expect((await get('/', {}, 'POST')).status).toBe(405); expect((await get('/nothing')).status).toBe(404);
  });
});

describe('reading a visit', () => {
  it('keeps the seconds of things there are to do, and nothing else', () => {
    expect(read(JSON.stringify({ page: sheet(1), room: 'ABC234', spent: { house: 5, piano: -1, cards: 1.5, drinks: '9', 'x\'; DROP': 5 }, leaving: 'yes' }))).toEqual({ page: sheet(1), room: 'ABC234', spent: { house: 5 }, leaving: false, pass: '' });
  });
  it('takes all the addresses one home has in the new internet for one', () => {
    expect(household('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2'); expect(household('2001:0db8:0001:0002::1')).toBe('2001:db8:1:2');
    expect(household('2001:db8::1')).toBe('2001:db8:0:0'); expect(household('2001:db8:1:3::1')).toBe('2001:db8:1:3'); expect(household('9.9.9.9')).toBe('9.9.9.9');
  });
});

describe('counting people', () => {
  it('counts one browser once a day however often it comes, and knows it the day after', async () => {
    await visit(1); await visit(1, {}, 50); await visit(2); let r = await report();
    expect([r.today, r.week, r.month, r.ever]).toEqual([2, 2, 2, 2]); expect(r.days.at(-1)).toMatchObject({ day: '2027-01-10', people: 2, fresh: 2 }); expect(r.span).toEqual({ people: 2, back: 0 });
    later(DAY); await visit(1); await visit(3); r = await report();
    expect([r.today, r.week, r.ever]).toEqual([2, 3, 3]); expect(r.days.at(-1)).toMatchObject({ people: 2, fresh: 1 }); expect(r.days.at(-2)).toMatchObject({ people: 2, fresh: 2 }); expect(r.span).toEqual({ people: 3, back: 1 });
  });
  it('lets a day fall out of the week and the month when it is over', async () => {
    await visit(1); later(6 * DAY); expect([(await report()).today, (await report()).week]).toEqual([0, 1]);
    later(DAY); expect([(await report()).week, (await report()).month]).toEqual([0, 1]); later(23 * DAY); expect([(await report()).month, (await report()).ever]).toEqual([0, 1]);
  });
  it('gives every day asked for, the empty ones too', async () => {
    for (const n of [7, 30, 90]) { const { days } = await report(n); expect(days).toHaveLength(n); expect(days.at(-1)!.day).toBe('2027-01-10'); expect(new Set(days.map((d) => d.day)).size).toBe(n); }
    expect((await report(100000)).days).toHaveLength(30);
  });
  it('keeps nobody\'s address, browser or room code', async () => {
    await visit(1, { room: 'ABC234' });
    const all = JSON.stringify(['visitors', 'spent', 'rooms', 'open_pages'].map((t) => book.all(`SELECT * FROM ${t}`)));
    expect(all).not.toMatch(/9\.9\.9|Firefox|ABC234/); expect(book.one('SELECT id FROM visitors').id).toMatch(/^[0-9a-f]{16}$/);
  });
  it('tells people apart by browser as well as by address', async () => {
    const body = JSON.stringify({ page: sheet(1), room: '' });
    for (const [ip, ua] of [['1.1.1.1', 'A'], ['1.1.1.1', 'B'], ['2.2.2.2', 'A'], ['1.1.1.1', 'A']]) await post(body, { 'CF-Connecting-IP': ip, 'User-Agent': ua });
    expect((await report()).ever).toBe(3);
  });
});

describe('people who signed in', () => {
  const edna = { pass: '' }, omar = { pass: '' };
  beforeEach(() => { edna.pass = passOf('google:42', 'Édna 🦊'); omar.pass = passOf('discord:7', 'Omar'); });
  it('are listed by name with what they did, whoever is there now first', async () => {
    await visit(1, { ...edna, spent: { house: 200, piano: 50, cards: 90 } }); later(HOUR); await visit(2, { ...omar, spent: { house: 10 } }); await visit(2, { ...omar, leaving: true }); await visit(1, { ...edna, spent: { house: 100 } }); later(MINUTE); await visit(2, { ...omar, leaving: true });
    const { members } = await report(); expect(members).toEqual([
      { name: 'Édna 🦊', door: 'google', last: Date.now() - MINUTE, here: true, days: 1, doing: [{ what: 'house', seconds: 300 }, { what: 'cards', seconds: 90 }, { what: 'piano', seconds: 50 }] },
      { name: 'Omar', door: 'discord', last: Date.now(), here: false, days: 1, doing: [{ what: 'house', seconds: 10 }] },
    ]);
    later(12 * MINUTE); expect((await report()).members.some((m) => m.here)).toBe(false);
  });
  it('are one person on every device, and take their newest name', async () => {
    await visit(1, edna); await visit(2, edna); later(DAY); await visit(3, { pass: passOf('google:42', 'Edna B') }); const r = await report();
    expect([r.ever, r.members.length, r.members[0].name, r.members[0].days]).toEqual([1, 1, 'Edna B', 2]);
  });
  it('are not counted a second time for having stood at the door first', async () => {
    await visit(1); expect((await report()).ever).toBe(1); await visit(1, edna); expect((await report()).ever).toBe(1); expect((await report()).today).toBe(1);
    await visit(1, omar); expect((await report()).ever).toBe(2);
  });
  it('take nothing from somebody nameless who has been inside, or came on another day', async () => {
    await visit(1, { spent: { house: 20 } }); await visit(1, edna); expect((await report()).ever).toBe(2);
    await visit(2); later(DAY); await visit(2, omar); expect((await report()).ever).toBe(4);
  });
  it('are believed only with a pass from the page, and not for ever', async () => {
    for (const pass of ['', 'x', 'x.y', `${edna.pass}x`, edna.pass.replace(/^./, 'x'), passOf('google:42', 'Edna', 'another secret'), 7]) await visit(1, { pass });
    expect((await report()).members).toEqual([]); expect(await holder(env, edna.pass)).toEqual({ id: 'google:42', name: 'Édna 🦊' });
    expect(await holder({}, edna.pass)).toBeNull(); later(7 * DAY - MINUTE); expect(await holder(env, edna.pass)).not.toBeNull(); later(2 * MINUTE); expect(await holder(env, edna.pass)).toBeNull();
  });
  it('get no pass without a secret, and never a very long name', () => {
    vi.stubEnv('VISIT_PASS_SECRET', ''); expect(visitPass({ id: 'google:42', name: 'Edna' })).toBeNull();
    const [text] = passOf('google:42', '🦊'.repeat(500)).split('.'); expect([...(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)))) as { name: string }).name]).toHaveLength(60);
  });
  it('are kept without their sign-in id, leave the list of the days they were not there, and are forgotten in the end', async () => {
    await visit(1, edna); expect(JSON.stringify(book.all('SELECT * FROM members'))).not.toContain('google:42'); later(8 * DAY); expect((await report(7)).members).toEqual([]); expect((await report(30)).members).toHaveLength(1);
    later(393 * DAY); await book.alarm(); expect(book.all('SELECT * FROM members')).toEqual([]);
  });
});

describe('who is there now', () => {
  it('counts whoever has not left, and forgets whoever went silent', async () => {
    await visit(1, { room: 'ABC234' }); await visit(2, { room: 'ABC234' }); await visit(3); expect((await report()).now).toEqual({ people: 3, rooms: 1 });
    await visit(2, { leaving: true }); expect((await report()).now).toEqual({ people: 2, rooms: 1 });
    later(10 * MINUTE); await visit(3); expect((await report()).now).toEqual({ people: 2, rooms: 1 }); later(2 * MINUTE); expect((await report()).now).toEqual({ people: 1, rooms: 0 });
  });
  it('counts the rooms of a day, and those where somebody had company', async () => {
    await visit(1, { room: 'ABC234' }); await visit(2, { room: 'ABC234' }); await visit(3, { room: 'XYZ789' }); await visit(3, { room: 'XYZ789' });
    expect((await report()).days.at(-1)).toMatchObject({ rooms: 2, shared: 1 });
  });
});

describe('counting time', () => {
  it('adds up what each person did, the longest first', async () => {
    await visit(1, { spent: { house: 100, piano: 40 } }); later(5 * MINUTE); await visit(1, { spent: { house: 300 } }); await visit(2, { spent: { house: 50 } });
    const r = await report(); expect(r.doing).toEqual([{ what: 'house', people: 2, seconds: 450 }, { what: 'piano', people: 1, seconds: 40 }]); expect(r.days.at(-1)).toMatchObject({ inside: 2, seconds: 450 });
  });
  it('believes nobody who says they did more than there was time for', async () => {
    await visit(1, { spent: { house: 99999 } }); expect(await spent('house')).toBe(330);
    later(MINUTE); await visit(1, { spent: { house: 99999 } }); expect(await spent('house')).toBe(420);
  });
  it('lets one browser have only so many pages at once', async () => {
    for (let i = 0; i < 40; i++) await visit(1, { spent: { house: 10 } }, 100 + i);
    expect(await spent('house')).toBe(120); await visit(1, { spent: { house: 10 } }, 100); expect(await spent('house')).toBe(130);
    later(12 * MINUTE); await visit(1, { spent: { house: 10 } }, 200); expect(await spent('house')).toBe(140);
  });
  it('stops for the day before it uses up what the whole account may write, says so, and starts again the next', async () => {
    await visit(1); const n = Number(book.one('SELECT n FROM writes').n); expect(n).toBeGreaterThan(3); storage.sql.exec('UPDATE writes SET n = ?', 39_999);
    expect((await report()).full).toBe(false); await visit(2); expect((await report()).full).toBe(true); await visit(3); expect((await report()).ever).toBe(2);
    later(DAY); await visit(3); expect((await report()).ever).toBe(3); expect((await report()).full).toBe(false);
  });
});

describe('forgetting', () => {
  it('looks in every day, and lets go of what is older than 400 days', async () => {
    await visit(1, { room: 'ABC234' }); expect(storage.alarm).toBe(Date.now() + DAY); const first = storage.alarm; later(HOUR); await visit(2); expect(storage.alarm).toBe(first);
    later(399 * DAY); await visit(2); await book.alarm(); expect((await report()).ever).toBe(2); expect(book.all('SELECT * FROM rooms')).toHaveLength(1); expect(storage.alarm).toBe(Date.now() + DAY);
    later(2 * DAY); await book.alarm(); expect((await report()).ever).toBe(1); expect(book.all('SELECT * FROM rooms')).toHaveLength(0); expect(book.all("SELECT * FROM spent WHERE day < '2028'")).toHaveLength(0); expect(book.all('SELECT * FROM open_pages')).toHaveLength(0); expect(book.all('SELECT * FROM writes')).toHaveLength(0);
  });
});
