import tables from '../server/coins.sql?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
import handler from '../api/coins.mjs';
import { seal, USER_COOKIE } from '../api/_user.mjs';
import { Purse } from '../src/net/purse';
import { CoinTable, type GameName } from '../src/play/cointable';
import { FakeD1, FakeStorage, only } from './fake-worker';
// @ts-expect-error
import server, { Tables } from '../server/coins.js';
const HOST = 'x.test', SECRET = 'a long secret', KEY = 'a key nobody can guess';
let d1: FakeD1, env: any, from = 0, lose: string | null = null, joins = 0, delay: Promise<void> | null = null;
const tick = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10, 12), toFake: ['Date'] });
  lose = null; delay = null;
  const rooms = new Map();
  d1 = new FakeD1(tables); env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async () => true }) };
  env.TABLES = { idFromName: (n: string) => n, get: (n: string) => { if (!rooms.has(n)) rooms.set(n, new Tables({ storage: new FakeStorage() }, env)); return rooms.get(n); } };
  vi.stubEnv('SIGN_IN_SECRET', SECRET); vi.stubEnv('COINS_SERVER', 'https://coins.test'); vi.stubEnv('COINS_SECRET', KEY); vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: any, init: any) => {
    if (url !== '/api/coins') return server.fetch(new Request(url, init), env);
    const body = init.body ? JSON.parse(init.body) : null;
    if (body?.what === 'join') joins++;
    if (delay) await delay;
    if (lose && body?.what === lose) throw new Error('lost');
    const out: any = {}; const res: any = { setHeader() {}, status: (n: number) => { out.code = n; return res; }, json: (d: any) => { out.data = d; } };
    const id = (init.body ? body.who : 'google:1');
    await handler({ method: init.method ?? 'GET', body, headers: { host: HOST, origin: `https://${HOST}`, cookie: `${USER_COOKIE}=${seal({ id, name: 'x' }, SECRET)}`, 'x-forwarded-for': `9.9.${from >> 8}.${from++ & 255}` } }, res);
    return { ok: out.code === 200, status: out.code, json: async () => out.data };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
async function guest(id: string, room: string, game: GameName = 'blackjack') {
  d1.db.exec(`INSERT OR REPLACE INTO purses (door, coins, seen, day, today) VALUES ('${id}', 100, 0, 0, 0)`); d1.db.exec(`INSERT OR IGNORE INTO grown VALUES ('${id}', 0)`);
  const purse = new Purse(() => {}, () => 0); await purse.opens({ id, name: 'x' } as any);
  const g = { room, at: -1, table: null as any, card() { const t = g.table.trouble(g.at); return t ?? (g.table.mine !== g.at ? g.table.waitsFor(g.at).head : 'playing'); } };
  g.table = new CoinTable({ game, chairs: true, bank: { get signedIn() { return purse.signedIn; }, get room() { return g.room; }, plays: (p) => purse.plays({ ...p, room: g.room }), counts() {}, lays() {} }, is: (v): v is any => !!v, show() {}, again() {} });
  return g;
}
type G = Awaited<ReturnType<typeof guest>>;
async function run(gs: G[], s: number) { const seen: string[] = []; for (let i = 0; i < s; i++) { vi.setSystemTime(Date.now() + 1000); for (const g of gs) g.table.update(1, true, g.at, false); await tick(); seen.push(gs[gs.length - 1].card()); } return seen; }
const held = (): (() => void) => { let go = (): void => {}; delay = new Promise((r) => { go = r; }); return () => { delay = null; go(); }; };
const getsUp = (g: G): void => { g.table.leave(); g.at = -1; };

describe('the card that counts your coins', () => {
  it('goes when somebody who played at home joins a room whose table is older', async () => {
    const h = await guest('google:h', 'BBB222'); h.at = 1; await run([h], 30);
    const b = await guest('google:2', ''); b.at = 0; await run([b], 5); getsUp(b); await run([b], 2);
    b.room = 'BBB222'; b.at = 0; expect((await run([h, b], 10)).slice(5)).toEqual(Array(5).fill('playing'));
  });
  it('goes when somebody moves to another room without getting up', async () => {
    const h = await guest('google:h', 'BBB222'); h.at = 1; await run([h], 30);
    const b = await guest('google:2', ''); b.at = 0; await run([b], 5); b.room = 'BBB222'; await run([h, b], 6);
    expect(b.table.state.sides.filter((s: unknown) => s)).toHaveLength(2);
  });
  it('leaves no chair taken by somebody who got up before the answer came', async () => {
    const g = await guest('google:4', 'CCC222'), go = held(); g.at = 0; g.table.update(1, true, 0, false); getsUp(g); go(); await tick(); expect(g.table.mine).toBe(-1);
    const h = await guest('google:5', 'CCC222'); h.at = 0; expect((await run([g, h], 6)).at(-1)).toBe('playing');
    g.at = 1; expect((await run([h, g], 6)).at(-1)).toBe('playing');
  });
  it('tells the table again when the word that somebody got up was lost', async () => {
    const g = await guest('google:6', 'DDD222'); g.at = 0; await run([g], 5); lose = 'leave'; getsUp(g); await tick(); lose = null;
    g.at = 1; expect((await run([g], 12)).at(-1)).toBe('playing');
  });
  it('frees the chair for the next guest by itself when the word that somebody got up was lost', async () => {
    const g = await guest('google:6', 'DDD222'); g.at = 0; await run([g], 5); lose = 'leave'; getsUp(g); expect(g.table.mine).toBe(-1); await tick(); lose = null;
    await run([g], 6); const h = await guest('google:8', 'DDD222'); h.at = 0; expect((await run([g, h], 3)).at(-1)).toBe('playing');
  });
  it('asks to sit down in a new room once, and not again and again', async () => {
    const b = await guest('google:2', ''); b.at = 0; await run([b], 5); b.room = 'BBB222'; await run([b], 6); joins = 0; await run([b], 15); expect(joins).toBe(0); expect(b.card()).toBe('playing');
  });
  it('says that a place is not free yet while the table waits for somebody who closed the page, and then seats the next one', async () => {
    const g = await guest('google:7', 'EEE222'); g.at = 0; await run([g], 5); const h = await guest('google:8', 'EEE222'); h.at = 0;
    const cards = await run([h], 70); expect(cards[1]).toBe('Not free yet'); expect(cards.at(-1)).toBe('playing');
  });
  it('says so when the same account sits in another window, and takes no chair from it by leaving', async () => {
    const g = await guest('google:9', 'FFF222'); g.at = 0; await run([g], 5); const h = await guest('google:9', 'FFF222'); h.at = 1;
    expect((await run([g, h], 30)).at(-1)).toBe('You are here already'); getsUp(h); await run([h, g], 25); expect(g.card()).toBe('playing'); expect(g.table.state.sides[0]).not.toBeNull();
  });
  it('still shows while an answer is on its way', async () => {
    const g = await guest('google:11', 'HHH222'), go = held(); g.at = 0; expect((await run([g], 7)).at(-1)).toBe('One moment'); go(); await tick(); expect(g.card()).toBe('playing');
  });
});
