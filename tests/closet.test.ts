import tables from '../server/wardrobe.sql?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/wardrobe.mjs';
import { seal, USER_COOKIE } from '../api/_user.mjs';
import { CAST } from '../src/characters/cast';
import { CAME_AS, fromLabels, labelsOf, type Look } from '../src/characters/wardrobe';
import { Closet, type Shelf } from '../src/net/closet';
import { FakeD1 } from './fake-worker';
// @ts-expect-error
import server from '../server/wardrobe.js';

const FACES = Object.keys(import.meta.glob('../public/faces/*.jpg', { query: '?url' }));
const HOST = 'www.midnightmovie.club', SECRET = 'a long secret', KEY = 'a key nobody can guess';
const EDNA = { id: 'google:42', name: 'Edna' }, BOB = { id: 'discord:7', name: 'Bob' };
const BOWLER: Look = [9, 0, 0, 0, 0], FEZ: Look = [5, 2, 0, 0, 3];
let d1: FakeD1, env: Record<string, unknown>, cookie: string, calls: string[], hold: Promise<void> | null, from = 0;

interface Asked { method?: string; body?: unknown; headers?: Record<string, string> }
async function site({ method = 'GET', body, headers = {} }: Asked = {}): Promise<{ code: number; data: Record<string, unknown>; heads: Record<string, string> }> {
  const out = { code: 0, data: {} as Record<string, unknown>, heads: {} as Record<string, string> };
  const res = { setHeader: (k: string, v: string) => { out.heads[k] = v; }, status: (n: number) => { out.code = n; return res; }, json: (d: Record<string, unknown>) => { out.data = d; } };
  await handler({ method, body, headers: { host: HOST, origin: `https://${HOST}`, cookie, 'x-forwarded-for': `9.9.${from >> 8}.${from++ & 255}`, ...headers } }, res);
  return out;
}
const signIn = (user: typeof EDNA | null): void => { cookie = user ? `${USER_COOKIE}=${seal(user, SECRET)}` : ''; };
const worker = (path: string, body: unknown = {}, key = KEY, method = 'POST'): Promise<Response> => server.fetch(new Request(`https://wardrobe.test${path}`, { method, headers: { Authorization: `Bearer ${key}` }, ...(method === 'POST' && { body: JSON.stringify(body) }) }), env);
const inside = (table: string): Record<string, unknown>[] => d1.db.prepare(`SELECT * FROM ${table}`).all();
const kept = async (who: string): Promise<unknown> => (await worker('/open', { who })).json();

beforeEach(() => {
  d1 = new FakeD1(tables); env = { WARDROBE: d1, WARDROBE_SECRET: KEY }; calls = []; hold = null;
  vi.stubEnv('SIGN_IN_SECRET', SECRET); vi.stubEnv('WARDROBE_SERVER', 'https://wardrobe.test'); vi.stubEnv('WARDROBE_SECRET', KEY);
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string | URL, init: { method?: string; body?: string; headers?: Record<string, string> }) => {
    if (url !== '/api/wardrobe') { try { return await server.fetch(new Request(url, { method: init.method, headers: init.headers, body: init.body }), env); } catch { return new Response('', { status: 500 }); } }
    calls.push(init.method ?? 'GET');
    const { code, data } = await site({ method: init.method, body: init.body });
    if (hold) await hold;
    return { ok: code === 200, status: code, json: async () => data };
  });
  signIn(EDNA);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const browser = (more: Partial<Shelf> = {}): { shelf: Shelf; closet: Closet; came: string[]; saved: () => number } => {
  const shelf: Shelf = { looks: {}, guest: '', owner: '', unsent: [], nick: '', nickUnsent: false, ...more }, came: string[] = [];
  let saves = 0;
  return { shelf, came, saved: () => saves, closet: new Closet(shelf, () => { saves++; }, (guest) => { came.push(guest); }) };
};

describe('the names clothes are kept by', () => {
  const NAMES = {
    hat: ['Bare head', 'Brown fedora', 'Black fedora', 'Cream fedora', 'Fez', 'Black beret', 'Red beret', 'Flat cap', 'Bowler', 'Top hat', 'Officer cap', 'Crimson top hat', 'Gold fedora'],
    clothes: ['Trench coat', 'Smoking jacket', 'Pullover and skirt', 'White dinner jacket', 'Roll-neck and long skirt', 'Waistcoat and tie', 'Mourning coat', 'Tweed suit', 'Velvet and gold', 'Officer coat and cape', 'Ringmaster', 'Phantom', 'Opening Night', 'Golden Reel'],
    gloves: ['Bare hands', 'White', 'Black leather', 'Brown leather', 'Tan', 'Navy', 'Grey', 'Plum leather', 'Crimson'],
    shoes: ['Bare feet', 'Brown lace-ups', 'Velvet slippers', 'Brown strap shoes', 'Black patent', 'Plum heels', 'Work boots', 'Black lace-ups', 'Tan lace-ups', 'Midnight patent', 'Black boots', 'Gold heels'],
    accessory: ['Nothing', 'Spectacles', 'Horn-rimmed glasses', 'Smoked glasses', 'Pince-nez', 'Monocle', 'Red carnation', 'White silk scarf', 'Crimson scarf', 'String of pearls', 'Silver chain'],
  };
  it.each(Object.entries(NAMES))('never change for the %s, because people have them in their wardrobe', async (rail, names) => {
    for (const name of names) {
      expect(labelsOf(fromLabels({ [rail]: name }))).toEqual({ [rail]: name });
      expect((await site({ method: 'POST', body: { who: EDNA.id, guest: '', looks: { Fox: { [rail]: name } } } })).code, name).toBe(200);
    }
  });
  it('are kept for every guest there is, who has a face among the people in the room', async () => {
    for (const make of CAST) {
      const { name } = make();
      expect((await site({ method: 'POST', body: { who: EDNA.id, guest: name, looks: { [name]: { hat: 'Officer cap' } } } })).code, name).toBe(200);
      expect(FACES, name).toContain(`../public/faces/${name.toLowerCase()}.jpg`);
    }
  });
  it('leave out what they came in, and what is no longer there', () => {
    expect(labelsOf(CAME_AS)).toEqual({});
    expect(labelsOf([1, 0, 0, 2, 0])).toEqual({ hat: 'Bare head', shoes: 'Brown lace-ups' });
    for (const odd of [null, undefined, 'x', {}, { hat: 'Crown', shoes: 7 }]) expect(fromLabels(odd)).toEqual(CAME_AS);
  });
});

describe('the wardrobe of an account', () => {
  it('is there on another computer, with the guest they last came as', async () => {
    const one = browser(), two = browser();
    await one.closet.opens(EDNA);
    void one.closet.keep('Cat', FEZ); void one.closet.keep('Fox', BOWLER);
    await one.closet.goesAs('Cat');
    await two.closet.opens(EDNA);
    expect(two.shelf).toMatchObject({ looks: { Cat: FEZ, Fox: BOWLER }, owner: EDNA.id, unsent: [] });
    expect(two.came).toEqual(['Cat']); expect(two.saved()).toBeGreaterThan(0);
  });
  it('takes over the clothes in the browser the first time, and wins after that', async () => {
    const old = browser({ looks: { Fox: [9, 0, 0, 0], Owl: [...FEZ] } });
    await old.closet.opens(EDNA);
    expect(await kept(EDNA.id)).toEqual({ guest: '', name: '', looks: { Fox: { hat: 'Bowler' }, Owl: labelsOf(FEZ) } });
    expect(old.shelf.unsent).toEqual([]);
    const other = browser({ looks: { Fox: [2, 0, 0, 0, 0], Bear: [2, 0, 0, 0, 0] } });
    await other.closet.opens(EDNA);
    expect(other.shelf.looks).toEqual({ Fox: BOWLER, Owl: FEZ });
  });
  it('is never given to the next one who signs in at the same browser', async () => {
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.keep('Fox', BOWLER);
    await it.closet.opens(null);
    signIn(BOB); it.came.length = 0;
    const opening = it.closet.opens(BOB);
    expect(it.shelf).toMatchObject({ looks: {}, owner: BOB.id }); expect(it.came).toEqual(['']);
    await opening;
    expect(await kept(BOB.id)).toEqual({ guest: '', name: '', looks: {} });
    signIn(EDNA); await it.closet.opens(EDNA);
    expect(it.shelf.looks).toEqual({ Fox: BOWLER });
  });
  it('is saved in the browser at every step, with what is still to be sent', async () => {
    const it = browser();
    await it.closet.opens(EDNA);
    const before = it.saved(), sending = it.closet.keep('Fox', BOWLER);
    expect(it.saved()).toBe(before + 1); expect(it.shelf.unsent).toEqual(['Fox']);
    await sending;
    expect(it.saved()).toBe(before + 2); expect(it.shelf.unsent).toEqual([]);
  });
  it('is not told again of the guest it knows from last time', async () => {
    const one = browser(), two = browser();
    await one.closet.opens(EDNA); await one.closet.goesAs('Owl');
    await two.closet.opens(EDNA); calls = []; await two.closet.goesAs('Owl');
    expect(calls).toEqual([]);
  });
  it('keeps going back to what they came in', async () => {
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.keep('Fox', BOWLER); await it.closet.keep('Fox', CAME_AS);
    expect(await kept(EDNA.id)).toEqual({ guest: '', name: '', looks: { Fox: {} } });
  });
  it('is asked for once, however often the page looks who is there', async () => {
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.opens(EDNA);
    expect(calls).toEqual(['GET']);
  });
  it('is told of a guest only when it is another one', async () => {
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.goesAs('Owl'); await it.closet.goesAs('Owl');
    expect(calls).toEqual(['GET', 'POST']);
    expect(await kept(EDNA.id)).toEqual({ guest: 'Owl', name: '', looks: {} });
  });
});

describe('a nickname', () => {
  it('follows the account, and going back to the name of the account does too', async () => {
    const one = browser();
    await one.closet.opens(EDNA); await one.closet.callsMe('Eddie');
    expect(one.shelf).toMatchObject({ nick: 'Eddie', nickUnsent: false });
    const two = browser();
    await two.closet.opens(EDNA);
    expect(two.shelf.nick).toBe('Eddie');
    await two.closet.keep('Fox', BOWLER);
    expect(await kept(EDNA.id)).toMatchObject({ name: 'Eddie' });
    await two.closet.callsMe('');
    expect(await kept(EDNA.id)).toMatchObject({ name: '', looks: { Fox: { hat: 'Bowler' } } });
  });
  it('is kept while the database is away, and sent when it is back', async () => {
    d1.broken = true;
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.callsMe('Eddie');
    expect(it.shelf).toMatchObject({ nick: 'Eddie', nickUnsent: true }); expect(it.saved()).toBe(1);
    d1.broken = false;
    const back = browser(it.shelf);
    await back.closet.opens(EDNA);
    expect(back.shelf).toMatchObject({ nick: 'Eddie', nickUnsent: false }); expect(await kept(EDNA.id)).toMatchObject({ name: 'Eddie' });
  });
  it('is not passed on to somebody else at the same browser', async () => {
    const it = browser({ owner: EDNA.id, nick: 'Eddie', nickUnsent: true });
    signIn(BOB); await it.closet.opens(BOB);
    expect(it.shelf).toMatchObject({ nick: '', nickUnsent: false }); expect(await kept(BOB.id)).toMatchObject({ name: '' });
  });
  it('is refused when it is too long or holds what cannot be seen, and cleaned when it is read', async () => {
    for (const name of ['x'.repeat(29), 'a\u0000b', 'a\u202eb', 7, null]) expect((await site({ method: 'POST', body: { who: EDNA.id, guest: '', looks: {}, name } })).code).toBe(400);
    expect((await site({ method: 'POST', body: { who: EDNA.id, guest: '', looks: {}, name: 'x'.repeat(28) } })).code).toBe(200);
    const it = browser(); await it.closet.opens(EDNA);
    expect(it.shelf.nick).toBe('x'.repeat(14));
  });
});

describe('when the database is away', () => {
  it('clothes stay in the browser, and reach the account the next time', async () => {
    const it = browser();
    await it.closet.opens(EDNA); await it.closet.keep('Fox', BOWLER);
    d1.broken = true;
    await it.closet.keep('Fox', FEZ);
    expect(it.shelf).toMatchObject({ looks: { Fox: FEZ }, unsent: ['Fox'] });
    const again = browser(it.shelf);
    await again.closet.opens(EDNA);
    expect(again.shelf.looks).toEqual({ Fox: FEZ }); expect(again.came).toEqual([]);
    d1.broken = false;
    const back = browser(again.shelf);
    await back.closet.opens(EDNA);
    expect(back.shelf).toMatchObject({ looks: { Fox: FEZ }, unsent: [] });
    expect(await kept(EDNA.id)).toMatchObject({ looks: { Fox: labelsOf(FEZ) } });
  });
  it('a guest without an account keeps clothes as before, and nobody is asked', async () => {
    const it = browser();
    await it.closet.opens(null); await it.closet.keep('Fox', BOWLER); await it.closet.goesAs('Fox');
    expect(it.shelf.looks).toEqual({ Fox: BOWLER }); expect(calls).toEqual([]);
  });
});

describe('while an answer is on its way', () => {
  it('clothes confirmed meanwhile are not undone by it', async () => {
    const first = browser();
    await first.closet.opens(EDNA); await first.closet.keep('Fox', BOWLER);
    const it = browser({ owner: EDNA.id, looks: { Fox: [...BOWLER] } });
    let go = (): void => {}; hold = new Promise((r) => { go = r; });
    void it.closet.opens(EDNA);
    const done = it.closet.keep('Fox', FEZ);
    hold = null; go(); await done;
    expect(it.shelf).toMatchObject({ looks: { Fox: FEZ }, unsent: [] });
    expect(await kept(EDNA.id)).toMatchObject({ looks: { Fox: labelsOf(FEZ) } });
  });
  it('and somebody else has signed in, it is not for them', async () => {
    const first = browser();
    await first.closet.opens(EDNA); await first.closet.keep('Fox', BOWLER);
    const it = browser();
    signIn(BOB); await it.closet.opens(EDNA);
    expect(it.shelf.looks).toEqual({}); expect(it.shelf.owner).toBe('');
    await it.closet.keep('Fox', FEZ);
    expect(it.shelf.unsent).toEqual(['Fox']); expect(await kept(BOB.id)).toEqual({ guest: '', name: '', looks: {} });
  });
});

describe('the door of the wardrobe', () => {
  const good = { who: EDNA.id, guest: 'Fox', looks: { Fox: { hat: 'Bowler' } } };
  it('knows every guest of the house', async () => {
    for (const make of CAST) { const { name } = make(); expect((await site({ method: 'POST', body: { ...good, guest: name, looks: { [name]: {} } } })).code, name).toBe(200); }
  });
  it('is closed to whoever has not signed in, and to other sites', async () => {
    expect((await site({ method: 'POST', body: JSON.stringify(good), headers: { origin: 'https://evil.test' } })).code).toBe(403);
    expect((await site({ method: 'POST', body: good, headers: { origin: '' } })).code).toBe(403);
    signIn(null);
    expect((await site()).code).toBe(401); expect((await site({ method: 'POST', body: good })).code).toBe(401);
    expect(inside('people')).toEqual([]);
  });
  it('refuses what is no wardrobe, and one meant for somebody else', async () => {
    for (const body of [null, 'x', [], {}, { ...good, guest: 'Ghost' }, { ...good, looks: [] }, { ...good, looks: null }, { ...good, looks: { Ghost: {} } }, { ...good, looks: { Fox: null } }, { ...good, looks: { Fox: { wings: 'Bowler' } } }, { ...good, looks: { Fox: { hat: 3 } } }, { ...good, looks: { Fox: { hat: 'x'.repeat(41) } } }, { ...good, looks: { Fox: { hat: '<b>' } } }]) expect((await site({ method: 'POST', body })).code, JSON.stringify(body)).toBe(400);
    expect((await site({ method: 'POST', body: { ...good, who: BOB.id } })).code).toBe(409);
    const no = await site({ method: 'DELETE' });
    expect(no.code).toBe(405); expect(no.heads['Cache-Control']).toBe('no-store');
    expect((await site({ method: 'POST', body: '{broken' })).code).toBe(400);
    expect(inside('people')).toEqual([]);
  });
  it('says so when it is not set up, does not answer, or is asked too often', async () => {
    d1.broken = true; expect((await site()).code).toBe(502); d1.broken = false;
    const headers = { 'x-forwarded-for': '8.8.8.8' };
    for (let n = 0; n < 60; n++) expect((await site({ headers })).code).toBe(200);
    expect((await site({ headers })).code).toBe(429);
    for (const k of ['WARDROBE_SERVER', 'WARDROBE_SECRET']) { vi.stubEnv(k, ''); expect((await site()).code).toBe(503); vi.stubEnv(k, k === 'WARDROBE_SERVER' ? 'https://wardrobe.test' : KEY); }
  });
});

describe('the database', () => {
  it('opens to the site alone', async () => {
    for (const key of ['', 'wrong', `${KEY}x`]) expect((await worker('/open', { who: EDNA.id }, key)).status).toBe(401);
    expect((await worker('/open', { who: EDNA.id }, KEY, 'GET')).status).toBe(404); expect((await worker('/nothing')).status).toBe(404);
    env.WARDROBE_SECRET = 'x'.repeat(16); expect((await worker('/open', { who: EDNA.id }, 'x'.repeat(16))).status).toBe(200);
    for (const key of [undefined, 'short']) { env.WARDROBE_SECRET = key; expect((await worker('/open', { who: EDNA.id }, key ?? '')).status).toBe(401); }
  });
  it('keeps one person for one sign-in, apart from the sign-in itself, and forgets all of them at once', async () => {
    await worker('/keep', { who: EDNA.id, guest: 'Fox', looks: { Fox: { hat: 'Fez' } } });
    await worker('/keep', { who: EDNA.id, guest: '', looks: { Fox: { hat: 'Bowler' }, Cat: {} } });
    await worker('/keep', { who: BOB.id, guest: '', looks: { Fox: {} } });
    expect(inside('people')).toHaveLength(2); expect(inside('doors')).toHaveLength(2); expect(inside('looks')).toHaveLength(3);
    expect(JSON.stringify(inside('people'))).not.toContain(EDNA.id);
    expect(await kept(EDNA.id)).toEqual({ guest: 'Fox', name: '', looks: { Fox: { hat: 'Bowler' }, Cat: {} } });
    d1.db.exec(`DELETE FROM people WHERE id = (SELECT person FROM doors WHERE door = '${EDNA.id}')`);
    expect(inside('doors')).toHaveLength(1); expect(inside('looks')).toHaveLength(1);
    expect(await kept(EDNA.id)).toEqual({ guest: '', name: '', looks: {} });
  });
});
