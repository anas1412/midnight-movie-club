import { dayOf } from '../server/limits.js';
import tables from '../server/coins.sql?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
import handler from '../api/coins.mjs';
import { seal, USER_COOKIE } from '../api/_user.mjs';
import { EVERY, Purse } from '../src/net/purse';
import { PRICES } from '../server/pieces.js';
import { FakeD1, FakeStorage, only } from './fake-worker';
// @ts-expect-error
import { wage } from '../server/wages.js';
// @ts-expect-error
import server, { Tables } from '../server/coins.js';

const HOST = 'www.midnightmovie.club', SECRET = 'a long secret', KEY = 'a key nobody can guess', MINUTE = 60_000, ROOM = 'ABC234';
const EDNA = { id: 'google:42', name: 'Edna' }, BOB = { id: 'discord:7', name: 'Bob' };
const luck = (...draws: number[]): void => { vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => { (a as unknown as Uint32Array)[0] = draws.length > 1 ? draws.shift()! : draws[0]; return a; }); };
let d1: FakeD1, env: Record<string, unknown>, cookie: string, open: Set<string>, calls: string[], from = 0;

interface Asked { method?: string; body?: unknown; headers?: Record<string, string> }
async function site({ method = 'GET', body, headers = {} }: Asked = {}): Promise<{ code: number; data: Record<string, unknown> }> {
  const out = { code: 0, data: {} as Record<string, unknown> };
  const res = { setHeader: () => {}, status: (n: number) => { out.code = n; return res; }, json: (d: Record<string, unknown>) => { out.data = d; } };
  await handler({ method, body, headers: { host: HOST, origin: `https://${HOST}`, cookie, 'x-forwarded-for': `9.9.${from >> 8}.${from++ & 255}`, ...headers } }, res);
  return out;
}
const signIn = (user: typeof EDNA | null): void => { cookie = user ? `${USER_COOKIE}=${seal(user, SECRET)}` : ''; };
const worker = (path: string, body: unknown = {}, key = KEY, method = 'POST'): Promise<Response> => server.fetch(new Request(`https://coins.test${path}`, { method, headers: { Authorization: `Bearer ${key}` }, ...(method === 'POST' && { body: JSON.stringify(body) }) }), env);
const stay = async (ms = 0, who = EDNA.id, room = ROOM): Promise<number> => { vi.setSystemTime(Date.now() + ms); return ((await (await worker('/stay', { who, room })).json()) as { coins: number }).coins; };
const evening = async (minutes: number): Promise<number> => { let coins = 0; for (let m = 0; m < minutes; m += 2) coins = await stay(2 * MINUTE); return coins; };

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10, 12), toFake: ['Date'] });
  open = new Set([ROOM]); calls = [];
  d1 = new FakeD1(tables); env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async (code: string) => open.has(code) }) };
  vi.stubEnv('SIGN_IN_SECRET', SECRET); vi.stubEnv('COINS_SERVER', 'https://coins.test'); vi.stubEnv('COINS_SECRET', KEY);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string | URL, init: { method?: string; body?: string; headers?: Record<string, string> }) => {
    if (url !== '/api/coins') { try { return await server.fetch(new Request(url, { method: init.method, headers: init.headers, body: init.body }), env); } catch { return new Response('', { status: 500 }); } }
    calls.push(init.method ?? 'GET');
    const { code, data } = await site({ method: init.method, body: init.body });
    return { ok: code === 200, status: code, json: async () => data };
  });
  signIn(EDNA); luck(0);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('staying in a public room', () => {
  it('earns a coin for each minute, and none for walking in', async () => {
    expect(await stay()).toBe(0); expect(await stay(2 * MINUTE)).toBe(2); expect(await stay(2 * MINUTE)).toBe(4);
  });
  it('draws one, two or three for each minute by itself, 50, 35 and 15 times in a hundred', async () => {
    const times = [0, 0, 0, 0]; for (let n = 0; n < 100; n++) { luck(n); times[wage()]++; } expect(times).toEqual([0, 50, 35, 15]);
    luck(99, 0, 50, 0); await stay(); luck(99, 0, 50, 0); expect(await stay(3 * MINUTE)).toBe(6); luck(50); expect(await stay(MINUTE)).toBe(8); expect(await stay(MINUTE - 1)).toBe(8);
  });
  it('is as lucky as it says, over many minutes', () => { vi.restoreAllMocks(); const times = [0, 0, 0, 0]; for (let i = 0; i < 20_000; i++) times[wage()]++; [0, 0.5, 0.35, 0.15].forEach((want, k) => expect(Math.abs(times[k] / 20_000 - want)).toBeLessThan(0.025)); });
  it('pays no more than 200 a day, even when the last draw is three', async () => { luck(99); await stay(); await evening(66); expect(await stay(MINUTE)).toBe(200); expect(await stay(MINUTE)).toBe(200); });
  it('loses no part of a minute between two messages', async () => {
    await stay(); expect(await stay(90_000)).toBe(1); expect(await stay(90_000)).toBe(3);
  });
  it('earns nothing in a private room, or in one that is not there', async () => {
    open.clear(); await stay(); expect(await stay(2 * MINUTE)).toBe(0);
  });
  it('pays for no time away', async () => {
    await stay(); expect(await stay(4 * MINUTE + 1)).toBe(0); expect(await stay(2 * MINUTE)).toBe(2);
  });
  it('earns once, however many pages are open', async () => {
    await stay(); await stay(MINUTE); await stay(); expect(await stay()).toBe(1);
  });
  it('stops at 200 a day, and begins again at midnight', async () => {
    await stay(); expect(await evening(198)).toBe(198); expect(await evening(20)).toBe(200);
    vi.setSystemTime(Date.UTC(2027, 0, 11, 1)); await stay(); expect(await stay(2 * MINUTE)).toBe(202);
  });
  it('counts one day from midnight GMT+1 to the next, summer and winter', () => {
    for (const month of [0, 6]) { const midnight = Date.UTC(2027, month, 10, 23), day = Date.UTC(2027, month, 11) / 86_400_000; expect([midnight - 1, midnight, midnight + 86_399_999, midnight + 86_400_000].map(dayOf)).toEqual([day - 1, day, day, day + 1]); }
  });
  it('begins the day at midnight GMT+1, an hour before midnight UTC, and only once', async () => {
    const full = async (): Promise<unknown> => ((await (await worker('/look', { who: EDNA.id })).json()) as { full?: boolean }).full; await stay(); await evening(200);
    vi.setSystemTime(Date.UTC(2027, 0, 10, 22, 58)); expect(await full()).toBe(true); await stay(); expect(await stay(MINUTE)).toBe(200); expect(await stay(MINUTE)).toBe(201); expect(await full()).toBeUndefined();
    expect(await evening(210)).toBe(400); expect(await full()).toBe(true);
  });
  it('says when the most of the day is reached, and no longer the day after', async () => {
    const look = async (): Promise<unknown> => (await worker('/look', { who: EDNA.id })).json(); await stay(); await evening(198); expect(await look()).toEqual({ coins: 198, owned: [] });
    await stay(2 * MINUTE); expect(await look()).toEqual({ coins: 200, owned: [], full: true }); vi.setSystemTime(Date.UTC(2027, 0, 11, 1)); expect(await look()).toEqual({ coins: 200, owned: [] });
  });
  it('keeps the coins of two people apart', async () => {
    await stay(); await stay(0, BOB.id); await stay(2 * MINUTE); expect(await stay(MINUTE, BOB.id)).toBe(3);
    expect(await (await worker('/look', { who: EDNA.id })).json()).toEqual({ coins: 2, owned: [] });
  });
});

describe('the spider\u2019s shop', () => {
  interface Bag { coins: number; owned: string[] }
  const buy = async (piece: unknown, who = EDNA.id): Promise<Bag> => (await worker('/buy', { who, piece })).json() as Promise<Bag>;
  const saved = (coins: number, who = EDNA.id): void => { d1.db.exec(`INSERT INTO purses (door, coins, seen, day, today) VALUES ('${who}', ${coins}, 0, 0, 0)`); };
  it('takes the price it asks, once, and remembers whose it is', async () => {
    saved(2800);
    expect(await buy('ringmaster')).toEqual({ coins: 1600, owned: ['ringmaster'] }); expect(await buy('ringmaster')).toEqual({ coins: 1600, owned: ['ringmaster'] });
    const now = await buy('phantom'); expect(now.coins).toBe(100); expect(now.owned.sort()).toEqual(['phantom', 'ringmaster']);
    expect(await (await worker('/look', { who: BOB.id })).json()).toEqual({ coins: 0, owned: [] });
  });
  it('sells nothing to whoever is a coin short, or has never earned one', async () => {
    saved(PRICES.phantom - 1); expect(await buy('phantom')).toEqual({ coins: PRICES.phantom - 1, owned: [] }); expect(await buy('golden-reel', BOB.id)).toEqual({ coins: 0, owned: [] });
  });
  it('sells for the last coin', async () => { saved(PRICES.phantom); expect(await buy('phantom')).toEqual({ coins: 0, owned: ['phantom'] }); });
  it('never takes a purse below nothing, however fast somebody pays', async () => {
    saved(2000); await Promise.all(['ringmaster', 'opening-night', 'golden-reel', 'phantom', 'ringmaster'].map((p) => buy(p)));
    const { coins, owned } = await buy('ringmaster'); expect(owned).toHaveLength(1); expect(coins).toBe(2000 - PRICES[owned[0] as keyof typeof PRICES]);
  });
  it('has nothing that is not on its list', async () => { saved(9000); for (const piece of ['crown', 'toString', '', null, 7]) expect(await buy(piece)).toEqual({ coins: 9000, owned: [] }); });
  it('leaves what is earned afterwards on top of what was left', async () => { saved(1200); await stay(); await buy('ringmaster'); expect(await stay(2 * MINUTE)).toBe(2); });
  it('is paid from the site only by whoever is signed in, and only for what it sells', async () => {
    saved(1200); const ask = (body: unknown, headers = {}): ReturnType<typeof site> => site({ method: 'POST', body, headers }), good = { who: EDNA.id, piece: 'ringmaster' };
    for (const piece of ['crown', 'toString', 7, null]) expect((await ask({ ...good, piece })).code, String(piece)).toBe(400);
    expect((await ask(good, { origin: 'https://evil.test' })).code).toBe(403); expect((await ask({ ...good, who: BOB.id })).code).toBe(409);
    signIn(null); expect((await ask(good)).code).toBe(401); signIn(EDNA);
    expect(await ask(good)).toEqual({ code: 200, data: { who: EDNA.id, coins: 0, owned: ['ringmaster'] } });
  });
  it('forgets the number that guests without a name once had', () => { const gone: string[] = []; vi.stubGlobal('localStorage', { removeItem: (k: string) => { gone.push(k); } }); new Purse(() => {}); expect(gone).toEqual(['mmc.guest']); });
  it('tells the purse whether it was sold, was too dear, or nobody answered', async () => {
    const owned: string[][] = [], purse = new Purse(() => {}, () => 0, (o) => { owned.push([...o]); });
    saved(1200); await purse.opens(EDNA); expect(owned).toEqual([[]]);
    d1.broken = true; expect(await purse.buys('ringmaster')).toBe('no answer'); d1.broken = false;
    expect(await purse.buys('ringmaster')).toBe('sold'); expect(purse.coins).toBe(0); expect(owned.at(-1)).toEqual(['ringmaster']); expect(await purse.buys('phantom')).toBe('short');
  });
  it('believes no answer that makes no sense, nor one for somebody else', async () => {
    let answer: unknown; const owned: string[][] = [], purse = new Purse(() => {}, () => 0, (o) => { owned.push([...o]); });
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => answer }));
    answer = { coins: 7, who: EDNA.id }; await purse.opens(EDNA); expect([purse.coins, owned]).toEqual([7, []]);
    for (const odd of [null, {}, { coins: '9', who: EDNA.id, owned: ['phantom'] }, { coins: 9.5, who: EDNA.id, owned: ['phantom'] }, { coins: 9, owned: ['phantom'] }, { coins: 9, who: EDNA.id, owned: 'phantom' }, { coins: 9, who: BOB.id, owned: ['phantom'] }]) { answer = odd; expect(await purse.buys('phantom'), JSON.stringify(odd)).toBe('no answer'); }
    expect([purse.coins, owned]).toEqual([7, []]);
    answer = { coins: 1, who: EDNA.id, owned: ['phantom'] }; const paid = purse.buys('phantom'), out = purse.opens(null); expect(await paid).toBe('no answer'); await out; expect([purse.coins, owned, purse.signedIn]).toEqual([null, [], false]);
  });
  it('says so when the site no longer knows who they are, and not when it only fails', async () => {
    let status = 200, refused = 0; const purse = new Purse(() => {}, () => 0, () => {}, () => { refused++; });
    vi.stubGlobal('fetch', async () => ({ ok: status === 200, status, json: async () => ({ coins: 7, who: EDNA.id }) }));
    await purse.opens(EDNA); for (status of [429, 502, 503]) await purse.buys('phantom'); expect(refused).toBe(0);
    for (status of [401, 409]) await purse.buys('phantom'); expect(refused).toBe(2);
    status = 401; const late = purse.buys('phantom'); void purse.opens(null); await late; expect(refused).toBe(2);
  });
  it('asks one thing at a time, so that nothing old is heard last', async () => {
    const waiting: (() => void)[] = [], purse = new Purse(() => {}, () => 0);
    vi.stubGlobal('fetch', () => new Promise((r) => { waiting.push(() => r({ ok: true, json: async () => ({ coins: waiting.length, who: EDNA.id, owned: [] }) })); }));
    const all = [purse.opens(EDNA), purse.glance(ROOM), purse.buys('phantom')], soon = (): Promise<void> => new Promise((r) => { setTimeout(r); });
    for (const n of [1, 2, 3]) { await soon(); expect(waiting).toHaveLength(n); waiting[n - 1](); }
    await Promise.all(all); expect(purse.coins).toBe(3); expect(purse.signedIn).toBe(true);
  });
  it('is not forgotten when an older answer comes in late', async () => {
    const owned: string[][] = [], purse = new Purse(() => {}, () => 0, (o) => { owned.push([...o]); });
    saved(1200); await purse.opens(EDNA); await Promise.all([purse.glance(ROOM), purse.buys('ringmaster')]); expect(owned.at(-1)).toEqual(['ringmaster']);
  });
  it('shows a bet leave and the whole prize come back, and lets the minute that pays in between say nothing of it', async () => {
    const steps: [number | null, number][] = [], purse = new Purse((c, gained) => { steps.push([c, gained]); }, () => 0); saved(100); await purse.opens(EDNA); steps.length = 0;
    purse.lays(1); expect(steps).toEqual([[99, -1]]); d1.db.exec('UPDATE purses SET coins = 101'); await purse.glance(ROOM); expect(purse.coins).toBe(99); purse.counts(101); expect(steps.at(-1)).toEqual([101, 2]); purse.lays(5); purse.lays(-5); expect(steps.at(-1)).toEqual([101, 5]); expect(purse.coins).toBe(101);
  });
});

describe('the tables, through the site', () => {
  const look = { who: '', room: ROOM, game: 'blackjack', what: 'look', at: 0, spot: 0 };
  beforeEach(() => { const rooms = new Map<string, { play(a: unknown): Promise<unknown> }>(); env.TABLES = { idFromName: (n: string) => n, get: (n: string) => { if (!rooms.has(n)) rooms.set(n, new Tables({ storage: new FakeStorage() }, env)); return rooms.get(n)!; } }; });
  it('are played by whoever signed in, and only watched by the others', async () => {
    d1.db.exec(`INSERT INTO purses (door, coins, seen, day, today) VALUES ('${EDNA.id}', 100, 0, 0, 0)`);
    const shown: (number | null)[] = [], purse = new Purse((c) => { shown.push(c); }, () => 0), play = { room: ROOM, game: 'blackjack' as const, at: 1, spot: 0 };
    expect(await purse.plays({ ...play, what: 'join' })).toBeNull(); expect(calls).toEqual([]); await purse.opens(EDNA); expect((await purse.plays({ ...play, what: 'join' }))!.table.mine).toBe(-1); const on = (await purse.plays({ ...play, what: 'grown' }))!; expect(on.table).toMatchObject({ mine: 1, grown: true, may: 100 });
    await purse.plays({ ...play, what: 'deal' }); expect(shown).toEqual([null, 100]); purse.counts(90); purse.counts(90); expect(shown).toEqual([null, 100, 90]);
    signIn(null); const seen = await site({ method: 'POST', body: look }); expect(seen.code).toBe(200); expect((seen.data.table as { state: { sides: unknown[] } }).state.sides[1]).not.toBeNull(); expect((await site({ method: 'POST', body: { ...look, what: 'join' } })).code).toBe(401); expect((await site({ method: 'POST', body: { ...look, room: '' } })).code).toBe(401);
    const gone = new Purse(() => {}); expect((await gone.plays({ ...play, what: 'look' }))!.table.mine).toBe(-1); expect(await gone.plays({ ...play, what: 'look', room: '' })).toBeNull();
  });
  it('are two for the slot machines: both are taken at once, and one purse pays at either', async () => {
    d1.db.exec(`INSERT INTO purses (door, coins, seen, day, today) VALUES ('${EDNA.id}', 100, 0, 0, 0)`); d1.db.exec(`INSERT INTO grown (door, at) VALUES ('${EDNA.id}', 0)`);
    for (const room of [ROOM, '']) { const purse = new Purse(() => {}, () => 0), play = { room, game: 'slots' as const, at: 0, spot: 0 }; await purse.opens(EDNA); const one = (await purse.plays({ ...play, what: 'join' }))!, two = (await purse.plays({ ...play, what: 'join', nth: 1 }))!; expect([one.table.mine, two.table.mine]).toEqual([0, 0]); const pulled = (await purse.plays({ ...play, what: 'spin', nth: 1 }))!, still = (await purse.plays({ ...play, what: 'look' }))!; expect(pulled.table.state).toMatchObject({ pull: 1 }); expect(still.table.state).toMatchObject({ pull: 0 }); expect(still.coins).toBe(pulled.coins); }
  });
  it('are for nobody without a name, and take no more free chips', async () => {
    signIn(null); for (const what of ['join', 'grown', 'deal']) expect((await site({ method: 'POST', body: { ...look, what } })).code).toBe(401);
    signIn(EDNA); expect((await site({ method: 'POST', body: { ...look, who: EDNA.id, what: 'join', pays: 'chips' } })).code).toBe(400); expect((await site({ method: 'POST', body: { ...look, who: EDNA.id, what: 'join', pays: 'coins' } })).code).toBe(200);
  });
  it('take no play that is not one, and none in the name of another', async () => {
    const good = { ...look, who: EDNA.id }; expect((await site({ method: 'POST', body: good })).code).toBe(200); expect((await site({ method: 'POST', body: { ...good, who: BOB.id } })).code).toBe(409);
    for (const odd of [{ game: 'poker' }, { game: 'constructor' }, { game: 7 }, { what: 'stir' }, { what: 'coins' }, { what: 'put' }, { pays: 'chips' }, { spot: 1 }, { at: -1 }, { at: 64 }, { at: 0.5 }, { spot: 157 }, { spot: '1' }, { room: 'abc' }, { room: null }]) expect((await site({ method: 'POST', body: { ...good, ...odd } })).code).toBe(400);
    expect((await site({ method: 'POST', body: good, headers: { origin: 'https://elsewhere.test' } })).code).toBe(403);
  });
});

describe('the coins on the screen', () => {
  let shown: [number | null, number][], clock: number, purse: Purse;
  beforeEach(() => { shown = []; clock = 0; purse = new Purse((coins, gained) => { shown.push([coins, gained]); }, () => clock); });
  const wait = async (ms: number, room = ROOM): Promise<void> => { for (let gone = 0; gone < ms; gone += 5000) { clock += 5000; vi.setSystemTime(Date.now() + 5000); await purse.glance(room); } };

  it('are there on signing in, and go up while staying, with what was gained', async () => {
    await purse.opens(EDNA); expect(shown).toEqual([[null, 0], [0, 0]]);
    await purse.glance(ROOM); await wait(EVERY); expect(shown.at(-1)).toEqual([1, 1]); luck(99); await wait(EVERY); expect(shown.at(-1)).toEqual([4, 3]);
    const again = new Purse((coins, gained) => { shown.push([coins, gained]); }, () => clock);
    await again.opens(EDNA); expect(shown.at(-1)).toEqual([4, 0]);
  });
  it('are asked about only once a minute, and not at all outside a public room', async () => {
    await purse.opens(EDNA); await wait(EVERY, ''); expect(calls).toEqual(['GET']);
    await purse.glance(ROOM); await wait(EVERY - 5000); expect(calls).toEqual(['GET', 'POST']); await wait(5000); expect(calls).toHaveLength(3);
  });
  it('are not shown to whoever has not signed in, or while the server is away', async () => {
    await purse.opens(EDNA); await purse.opens(null); expect(purse.coins).toBeNull(); calls = []; await wait(EVERY); expect(calls).toEqual([]);
    d1.broken = true; await purse.opens(EDNA); expect(purse.coins).toBeNull();
  });
  it('stay as they were when the server goes away for a moment', async () => {
    await purse.opens(EDNA); await purse.glance(ROOM); await wait(EVERY); d1.broken = true; await wait(EVERY); expect(purse.coins).toBe(1);
  });
  it('come with a sign once the day has given all it gives, which goes at midnight even behind a private door, and with whoever signs out', async () => {
    const signs: boolean[] = [], p = new Purse((_, __, full) => { signs.push(full); }, () => clock); await stay(); await evening(200);
    await p.opens(EDNA); expect(signs).toEqual([false, true]); p.counts(150); expect(signs.at(-1)).toBe(true); await p.glance(''); expect(signs.at(-1)).toBe(true);
    vi.setSystemTime(Date.UTC(2027, 0, 11, 0, 1)); await p.glance(''); expect(signs.at(-1)).toBe(false);
    vi.setSystemTime(Date.UTC(2027, 0, 10, 22)); await p.opens(null); await p.opens(EDNA); expect(signs.at(-1)).toBe(true); signIn(null); await p.opens(null); expect(signs.at(-1)).toBe(false);
  });
  it('are never those of the one before', async () => {
    await purse.opens(EDNA); await purse.glance(ROOM); await wait(EVERY); signIn(BOB); await purse.opens(BOB); expect(shown.slice(-2)).toEqual([[null, 0], [0, 0]]);
  });
});

describe('the door of the coins', () => {
  const good = { who: EDNA.id, room: ROOM };
  it('is closed to other sites, to whoever has not signed in and to what makes no sense', async () => {
    expect((await site({ method: 'POST', body: JSON.stringify(good) })).code).toBe(200);
    for (const origin of ['https://evil.test', '']) expect((await site({ method: 'POST', body: good, headers: { origin } })).code).toBe(403);
    for (const body of [null, '{broken', {}, { ...good, room: 'abc' }, { ...good, room: 7 }]) expect((await site({ method: 'POST', body })).code, JSON.stringify(body)).toBe(400);
    expect((await site({ method: 'POST', body: { ...good, who: BOB.id } })).code).toBe(409); expect((await site({ method: 'DELETE' })).code).toBe(405);
    signIn(null); expect((await site()).code).toBe(401); expect((await site({ method: 'POST', body: good })).code).toBe(401);
  });
  it('says so when it is not set up, or does not answer', async () => {
    d1.broken = true; expect((await site()).code).toBe(502);
    vi.stubEnv('COINS_SERVER', ''); expect((await site()).code).toBe(503);
  });
  it('opens the database to the site alone', async () => {
    for (const key of ['', 'wrong', `${KEY}x`]) expect((await worker('/look', { who: EDNA.id }, key)).status).toBe(401);
    expect((await worker('/look', {}, KEY, 'GET')).status).toBe(404); expect((await worker('/nothing')).status).toBe(404);
    for (const key of [undefined, 'short']) { env.COINS_SECRET = key; expect((await worker('/look', { who: EDNA.id }, key ?? '')).status).toBe(401); }
  });
});
