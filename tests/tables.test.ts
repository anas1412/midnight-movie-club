import tables from '../server/coins.sql?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Table } from '../src/play/cards';
import type { Slots } from '../src/play/reels';
import { SPOTS, staked, type Wheel } from '../src/play/wheel';
import { FINE, middleOf, spotOf, type Match } from '../src/play/legs';
import { FakeD1, FakeStorage, only } from './fake-worker';

vi.mock('../src/play/pays', async (real) => ({ ...await real<typeof import('../src/play/pays')>(), STAKES: [10, 20, 50] }));

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server } = await import('../server/coins.js');
// @ts-expect-error
const { Tables } = await import('../server/tables.js');
// @ts-expect-error
const { shuffled } = await import('../server/shuffled.js');

const KEY = 'a key nobody can guess', DAY = 86_400_000, EDNA = 'google:42', BOB = 'discord:7', RED = SPOTS.findIndex((s) => s.says === 'Red'), BLACK = SPOTS.findIndex((s) => s.says === 'Black'), SEVENTEEN = SPOTS.findIndex((s) => s.kind === 'number' && s.covers[0] === 17);
interface Seen<T> { v: number; rest: number | null; mine: number; grown: boolean; may: number; state: T }
interface Answer<T> { coins: number; table: Seen<T> }
interface Room { ctx: { storage: FakeStorage }; it: { alarm(): Promise<void>; play(a: unknown): Promise<unknown> } }
let d1: FakeD1, env: Record<string, unknown>, rooms: Map<string, Room>;

const open = (name: string): Room => { const ctx = { storage: rooms.get(name)?.ctx.storage ?? new FakeStorage() }, room = { ctx, it: new Tables(ctx, env) }; rooms.set(name, room); return room; };
const post = (path: string, body: unknown): Promise<Response> => server.fetch(new Request(`https://coins.test${path}`, { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) }), env);
const ask = async <T>(game: string, what: string, more: Record<string, unknown> = {}): Promise<Answer<T>> => (await post('/table', { who: EDNA, room: 'ABC234', game, what, at: 0, spot: 0, ...more })).json() as Promise<Answer<T>>;
const jack = (what: string, more = {}): Promise<Answer<Table>> => ask('blackjack', what, more), wheel = (what: string, more = {}): Promise<Answer<Wheel>> => ask('roulette', what, more);
const coins = async (who = EDNA): Promise<number> => ((await (await post('/look', { who })).json()) as { coins: number }).coins;
const saved = (n: number, who = EDNA, grown = true): void => { d1.db.exec(`INSERT OR REPLACE INTO purses (door, coins, seen, day, today) VALUES ('${who}', ${n}, 0, 0, 0)`); if (grown) d1.db.exec(`INSERT OR IGNORE INTO grown VALUES ('${who}', 0)`); };
const rows = (table: string): number => (d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const net = (n: number, who = EDNA, day = Math.floor(Date.now() / DAY)): void => { d1.db.exec(`INSERT OR REPLACE INTO tallies VALUES ('${who}', ${day}, ${n})`); };
const later = async (ms: number): Promise<void> => {
  const until = Date.now() + ms;
  for (;;) {
    const due = [...rooms.values()].filter((r) => r.ctx.storage.alarm !== null && r.ctx.storage.alarm <= until).sort((a, b) => a.ctx.storage.alarm! - b.ctx.storage.alarm!)[0];
    if (!due) break;
    vi.setSystemTime(Math.max(Date.now(), due.ctx.storage.alarm!)); due.ctx.storage.alarm = null; await due.it.alarm().catch(() => {});
  }
  vi.setSystemTime(until);
};
const falls = (n: number): void => { vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => { (a as unknown as Uint32Array)[0] = n; return a; }); };
const cards = (...top: number[]): void => {
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !top.includes(c)), want = [...rest, ...top.reverse()], now = Array.from({ length: 52 }, (_, i) => i), js: number[] = [];
  for (let i = 51; i > 0; i--) { const j = now.indexOf(want[i]); js.push(j); [now[i], now[j]] = [now[j], now[i]]; }
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => { (a as unknown as Uint32Array)[0] = js.shift()!; return a; });
};
const ACE = 0, NINE = 8, TEN = 9, KING = 12, SIX = 5, FIVE = 4, HEART = 13;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10, 12), toFake: ['Date'] });
  rooms = new Map(); d1 = new FakeD1(tables);
  env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async () => true }), TABLES: { idFromName: (n: string) => n, get: (n: string) => ({ play: (a: unknown) => (rooms.get(n) ?? open(n)).it.play(a) }) } };
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a pack nobody can guess', () => {
  it('has every card once, in another order each time', () => { const a = shuffled(), b = shuffled(); expect([...a].sort((x: number, y: number) => x - y)).toEqual(Array.from({ length: 52 }, (_, i) => i)); expect(a).not.toEqual(b); });
});

describe('blackjack for coins', () => {
  it('is dealt only to those who said they are grown up, once', async () => {
    saved(100, EDNA, false); const no = await jack('join'); expect(no.table).toMatchObject({ mine: -1, grown: false }); expect(no.table.state.sides).toEqual([null, null, null, null]);
    expect((await jack('grown')).table).toMatchObject({ mine: 0, grown: true, may: 100 }); await jack('leave'); expect((await jack('join')).table.mine).toBe(0); expect(rows('grown')).toBe(1);
  });
  it('takes the bet when the cards come out, and pays when the hand is over', async () => {
    saved(100); await jack('join'); cards(TEN, NINE, KING, SIX, TEN + HEART);
    const dealt = await jack('deal'); expect(dealt.coins).toBe(90); expect(dealt.table.state.sides[0]).toMatchObject({ cards: [TEN, KING], bet: 10 });
    const won = await jack('stand'); expect(won.table.state.house).toEqual([NINE, SIX, TEN + HEART]); expect(won.table.state.sides[0]!.won).toBe(10); expect(won.coins).toBe(110); expect(await coins()).toBe(110); expect([rows('wagers'), rows('tallies')]).toEqual([0, 1]);
  });
  it('lets somebody whose purse was empty bet again as soon as they have earned a coin, without getting up', async () => {
    saved(0); await jack('join'); expect((await jack('deal')).table.state.hand).toBe(0); saved(15); expect((await jack('look')).table.state.sides[0]!.chips).toBe(15); expect((await jack('deal')).table.state.hand).toBe(1);
  });
  it('never shows the card that lies face down', async () => { saved(100); await jack('join'); cards(TEN, NINE, KING, SIX); const { state } = (await jack('deal')).table; expect(state.hidden).toBe(true); expect(state.house).toEqual([NINE, NINE]); expect(JSON.stringify((await jack('look')).table)).not.toContain('cards":[5'); });
  it('takes a second bet for doubling, and loses both', async () => {
    saved(30); await jack('join'); cards(FIVE, TEN, SIX, NINE, ACE); const twice = (await jack('deal'), await jack('double')); expect(twice.table.state.sides[0]).toMatchObject({ bet: 20, won: -20 }); expect(twice.coins).toBe(10); expect(rows('wagers')).toBe(0);
    cards(FIVE, TEN, SIX, NINE, ACE); await jack('deal'); expect((await jack('double')).table.state.sides[0]!.bet).toBe(10);
  });
  it('pays a blackjack three to two at once', async () => { saved(100); await jack('join'); cards(ACE, NINE, KING, SIX); expect((await jack('deal')).coins).toBe(115); expect(rows('wagers')).toBe(0); });
  it('gives no chips to whoever runs out, and deals them nothing', async () => {
    saved(10); await jack('join'); cards(TEN, NINE, NINE + HEART, KING, SIX); await jack('deal'); const out = await jack('hit'); expect(out.coins).toBe(0); expect(out.table.state.sides[0]!.chips).toBe(0); expect((await jack('deal')).table.state.hand).toBe(out.table.state.hand); expect((await jack('less')).table.state.sides[0]!.stake).toBe(10);
  });
  it('goes on for as long as there are coins, however many are lost in a day', async () => {
    saved(1000); net(-500); expect((await jack('join')).table.may).toBe(500); cards(TEN, NINE, NINE + HEART, KING, SIX); await jack('deal'); await jack('hit'); expect(await jack('look')).toMatchObject({ coins: 490, table: { may: 490 } });
  });
  it('lets nobody bet at two tables what they have only once', async () => {
    saved(10); await jack('join'); await jack('join', { room: 'XYZ789' }); cards(TEN, NINE, NINE + HEART, KING); expect((await jack('deal')).coins).toBe(0); const other = await jack('deal', { room: 'XYZ789' }); expect(other.table.state.turn).toBe(-1); expect(other.table.state.sides[0]).toMatchObject({ ready: false, chips: 0, cards: [] }); expect(other.coins).toBe(0); expect(rows('wagers')).toBe(1);
  });
  it('lets nobody buy in the shop what is on the table', async () => { saved(1000); await jack('join'); cards(TEN, NINE, NINE + HEART, KING); await jack('deal'); expect(await (await post('/buy', { who: EDNA, piece: 'golden-reel' })).json()).toEqual({ coins: 990, owned: [] }); });
  it('is for four in turn, each with their own coins, and only their own cards to play', async () => {
    saved(100); saved(50, BOB); await jack('join'); expect((await jack('join', { who: BOB })).table.mine).toBe(-1); expect((await jack('join', { who: BOB, at: 2 })).table.mine).toBe(2); await jack('deal'); cards(TEN, SIX, NINE, KING, SIX + HEART, NINE + HEART, FIVE); const both = await jack('deal', { who: BOB }); expect(both.table.state.turn).toBe(0); expect(both.coins).toBe(40);
    expect((await jack('stand', { who: BOB })).table.state.turn).toBe(0); expect((await jack('stand')).table.state.turn).toBe(2); expect((await jack('stand', { who: BOB })).table.state.turn).toBe(-1); expect(await coins()).toBe(110); expect(await coins(BOB)).toBe(40);
  });
  it('finishes the hand of whoever gets up or goes missing, and keeps the seat warm for a minute', async () => {
    saved(100); await jack('join'); cards(TEN, NINE, KING, SIX, TEN + HEART); await jack('deal'); await jack('leave'); expect(await coins()).toBe(110); expect((await jack('look')).table.state.sides[0]).toBeNull();
    await jack('join'); cards(TEN, NINE, KING, SIX, TEN + HEART); await jack('deal'); await later(50_000); expect((await jack('look')).table.state.turn).toBe(0); await later(59_000); expect(rows('wagers')).toBe(1); await later(2000); expect(rows('wagers')).toBe(0); expect(await coins()).toBe(120); expect([...rooms.values()][0].ctx.storage.kept.size).toBe(0);
  });
  it('goes on where it was when the server starts again', async () => { saved(100); await jack('join'); cards(TEN, NINE, KING, SIX, TEN + HEART); await jack('deal'); open('ABC234:blackjack'); const won = await jack('stand'); expect(won.table.state.house).toEqual([NINE, SIX, TEN + HEART]); expect(won.coins).toBe(110); });
  it('gives a bet back when the server fell over before the cards came out', async () => {
    saved(100); await jack('join'); const { ctx } = rooms.get('ABC234:blackjack')!, put = ctx.storage.put; ctx.storage.put = async (all) => { if ((all.table as { house: { table: Table } } | undefined)?.house.table.turn === 0) throw new Error('gone'); await put(all); };
    cards(TEN, NINE, KING, SIX); expect((await jack('deal').catch(() => null))).toBeNull(); expect(rows('wagers')).toBe(1); ctx.storage.put = put; vi.restoreAllMocks(); expect((await jack('look')).coins).toBe(100); expect(rows('wagers')).toBe(0);
  });
  it('pays once, and does pay, when the database was away at the end of a hand', async () => {
    saved(100); await jack('join'); cards(TEN, NINE, KING, SIX, TEN + HEART); await jack('deal'); const { batch } = d1; d1.batch = async () => { throw new Error('D1_ERROR'); }; await expect(jack('stand')).rejects.toThrow(); d1.batch = batch; await later(31_000); expect(await coins()).toBe(110); await jack('look'); expect(await coins()).toBe(110);
  });
  it('is played alone, away from everybody, without a room', async () => { saved(100); saved(100, BOB); expect((await jack('join', { room: '' })).table.mine).toBe(0); expect((await jack('join', { room: '', who: BOB })).table.mine).toBe(0); expect([...rooms.keys()]).toEqual([`alone:${EDNA}:blackjack`, `alone:${BOB}:blackjack`]); });
  it('is watched by those who are not in it, and not played by them', async () => { saved(100); await jack('join'); const seen = await jack('look', { who: '' }); expect(seen).toMatchObject({ coins: 0, table: { mine: -1, may: 0 } }); expect(seen.table.state.sides[0]).not.toBeNull(); await jack('deal', { who: '' }); expect((await jack('look')).table.state.sides[0]!.ready).toBe(false); });
});

describe('the free chips there once were', () => {
  it('are not dealt any more, and a table left over from them is put away without a coin moving', async () => {
    expect((await post('/chips', { who: EDNA, room: 'ABC234', game: 'blackjack', what: 'join', at: 0, spot: 0 })).status).toBe(404);
    saved(100); await jack('join'); cards(TEN, NINE, KING, SIX); await jack('deal'); const room = rooms.get('ABC234:blackjack')!, kept = JSON.parse(room.ctx.storage.kept.get('table')!) as object; const old = open('ABC234:blackjack:chips'); old.ctx.storage.kept.set('table', JSON.stringify({ ...kept, kind: 'chips' })); await old.it.alarm();
    expect(old.ctx.storage.kept.size).toBe(0); expect([await coins(), rows('wagers')]).toEqual([90, 1]);
  });
  it('are swept away at night, and the coins are not', async () => { net(-50, 'chips:guest:1'); net(-50, EDNA, 3); d1.db.exec(`INSERT INTO wagers VALUES ('a', 'chips:guest:1', 10), ('b', '${EDNA}', 10)`); await server.scheduled({}, env); expect(d1.db.prepare('SELECT door FROM tallies UNION ALL SELECT door FROM wagers').all().map((r: { door: string }) => r.door)).toEqual([EDNA, EDNA]); });
});

describe('roulette for coins', () => {
  it('takes what is on the cloth when the ball rolls, and pays when it has fallen', async () => {
    saved(100); await wheel('join', { at: 3 }); await wheel('put', { spot: SEVENTEEN }); const on = await wheel('put', { spot: RED }); expect(on.coins).toBe(100); expect(on.table.state.sides[0]).toMatchObject({ who: 3, chips: 80 });
    falls(17); const rolls = await wheel('ready'); expect(rolls.coins).toBe(80); expect(rolls.table.state).toMatchObject({ rolling: true, number: 17 }); expect(rolls.table.rest).toBe(14_500); await later(14_000); expect(rows('wagers')).toBe(1); await later(1000); expect(await coins()).toBe(80 + 360); const end = await wheel('look'); expect(end.table.state.sides[0]).toMatchObject({ won: 340, chips: 440 }); expect(end.coins).toBe(440);
    falls(18); await wheel('again'); await wheel('ready'); await later(15_000); expect((await wheel('look')).coins).toBe(440); 
  });
  it('waits for everybody, but no longer than the sand', async () => {
    saved(100); saved(100, BOB); await wheel('join'); await wheel('join', { who: BOB, at: 1 }); await wheel('put', { spot: RED }); falls(17); expect((await wheel('ready')).table.state.rolling).toBe(false); await later(20_000); expect((await wheel('look', { who: BOB })).table.state.rolling).toBe(false); await later(6000); expect((await wheel('look')).table.state.rolling).toBe(true); await later(15_000); expect(await coins()).toBe(90); expect(await coins(BOB)).toBe(100);
  });
  it('spins round after round by itself for somebody who sits alone, with a bet or without, and stops when they are gone', async () => {
    saved(100); await wheel('join'); const at = async (ms: number): Promise<Wheel> => { await later(ms); return (await wheel('look')).table.state; }; expect((await wheel('look')).table.rest).toBeGreaterThan(24_000); falls(17); expect(await at(26_000)).toMatchObject({ rolling: true, spin: 1 }); expect(await at(15_000)).toMatchObject({ rolling: false, last: [17] });
    await wheel('put', { spot: RED }); expect(await at(26_000)).toMatchObject({ rolling: true, spin: 2 }); expect(await coins()).toBe(90); const end = await at(15_000); expect(end.sides[0]!.won).toBe(-10); await wheel('leave'); expect((await wheel('look', { who: '' })).table).toMatchObject({ rest: null, state: { spin: 0 } });
  });
  it('takes a spin of 200, and then the next one', async () => {
    saved(1000); await wheel('join'); for (const spot of [1, 2, 3, 4]) for (let i = 0; i < 6; i++) await wheel('put', { spot }); const on = await wheel('look'); expect(staked(on.table.state.sides[0]!.bets)).toBe(200); expect(on.table.state.sides[0]!.chips).toBe(800); falls(17); expect((await wheel('ready')).coins).toBe(800); await later(15_000);
    const end = await wheel('look'); expect(end.coins).toBe(800); expect(end.table).toMatchObject({ may: 800 }); expect(end.table.state.sides[0]).toMatchObject({ won: -200, chips: 800 }); await wheel('again'); expect(staked((await wheel('look')).table.state.sides[0]!.bets)).toBe(200);
  });
  it('pays whoever walked off while the ball was rolling', async () => { saved(100); await wheel('join'); await wheel('put', { spot: BLACK }); falls(17); await wheel('ready'); expect((await wheel('leave')).table.mine).toBe(-1); await later(16_000); expect(await coins()).toBe(110); });
  it('gives back what was on the cloth to whoever leaves before', async () => { saved(100); await wheel('join'); await wheel('put', { spot: BLACK }); await wheel('leave'); expect(await coins()).toBe(100); expect(rows('tallies')).toBe(0); });
  it('lets nobody bet more than they have, whatever they lost today', async () => { saved(20); await wheel('join'); for (let i = 0; i < 4; i++) await wheel('put', { spot: RED }); expect(staked((await wheel('look')).table.state.sides[0]!.bets)).toBe(20); await wheel('leave'); saved(500, BOB); net(-170, BOB); await wheel('join', { who: BOB }); for (let i = 0; i < 5; i++) await wheel('put', { spot: RED, who: BOB }); expect(staked((await wheel('look', { who: BOB })).table.state.sides[0]!.bets)).toBe(50); });
  it('sends nobody the seat of somebody else', async () => { saved(100); saved(100, BOB); await wheel('join', { at: 2 }); expect((await wheel('join', { at: 2, who: BOB })).table.mine).toBe(-1); expect((await wheel('join', { at: 4, who: BOB })).table.mine).toBe(1); });
});

describe('darts between two', () => {
  const D1 = spotOf({ x: Math.round(middleOf({ n: 1, times: 2 }).x * FINE), y: Math.round(middleOf({ n: 1, times: 2 }).y * FINE) });
  const line = async (what: string, who = EDNA, more: Record<string, unknown> = {}): Promise<Answer<Match>> => (await post('/table', { who, room: 'ABC234', game: 'darts', what, at: who === EDNA ? 0 : 1, spot: 0, ...more })).json() as Promise<Answer<Match>>;
  const both = async (): Promise<void> => { await line('join'); await line('join', BOB); };
  const ready = async (): Promise<Answer<Match>> => { await line('ready'); return line('ready', BOB); };
  const wins = async (name = 'ABC234:darts'): Promise<string> => {
    const kept = JSON.parse(rooms.get(name)!.ctx.storage.kept.get('table')!) as { house: { match: Match } }, m = kept.house.match; for (const s of m.sides) s!.left = 2; m.start = 2; rooms.get(name)!.ctx.storage.kept.set('table', JSON.stringify(kept)); open(name);
    const who = m.turn === 0 ? EDNA : BOB; expect((await line('throw', who, { spot: D1 })).table.state.ends).toBe('won'); await line('fetch', who); return who;
  };
  it('takes the same from both when both are ready, and gives both to the winner', async () => {
    saved(100); saved(100, BOB); await both(); await line('more'); expect((await line('ready')).coins).toBe(100); const on = await ready(); expect([on.coins, await coins(), rows('wagers')]).toEqual([80, 80, 2]); expect(on.table.state.bet).toEqual({ leg: 1, staked: 20, winner: null });
    expect(await wins()).toBe(EDNA); expect([await coins(), await coins(BOB), rows('wagers')]).toEqual([120, 80, 0]); expect(d1.db.prepare('SELECT a, b, net FROM pairs').get()).toEqual({ a: BOB, b: EDNA, net: -20 });
    await ready(); expect(await wins()).toBe(BOB); expect([await coins(), await coins(BOB)]).toEqual([100, 100]);
  });
  it('takes from neither when one cannot pay', async () => {
    saved(100); saved(10, BOB); await both(); await line('join', BOB, { room: 'XYZ789', at: 0 }); await line('join', EDNA, { room: 'XYZ789', at: 1 }); await ready(); expect(await coins(BOB)).toBe(0); await line('ready', EDNA, { room: 'XYZ789' }); const no = await line('ready', BOB, { room: 'XYZ789' }); expect(no.table.state.bet).toBeNull(); expect(no.table.state.sides.find((s) => s!.who === 0)!.chips).toBe(0); expect([await coins(), rows('wagers')]).toEqual([90, 2]);
  });
  it('stops at 100 won from the same person in a day, and at no more from another or tomorrow', async () => {
    saved(1000); saved(1000, BOB); d1.db.exec(`INSERT INTO pairs VALUES ('${BOB}', '${EDNA}', ${Math.floor(Date.now() / DAY)}, -80)`); await both(); expect((await line('look')).table).toMatchObject({ may: 20, pair: false }); expect((await line('look')).table.state.sides.map((s) => s!.chips)).toEqual([20, 20]);
    await line('more'); await line('more'); expect((await ready()).table.state.bet).toBeNull(); await line('less'); expect((await ready()).table.state.bet).not.toBeNull(); expect(await wins()).toBe(EDNA); expect((await line('look')).table).toMatchObject({ may: 0, pair: true }); await line('less'); expect((await ready()).table.state.bet!.winner).toBe(0);
    await line('leave', BOB); saved(1000, 'google:9'); await line('join', 'google:9', { at: 2 }); expect((await line('look')).table).toMatchObject({ may: 100, pair: false }); await line('leave', 'google:9', { at: 2 }); await later(DAY); await both(); expect((await line('look')).table.may).toBe(100);
  });
  it('goes to whoever stays when the other leaves or is gone for a minute', async () => {
    saved(100); saved(100, BOB); await both(); await ready(); await line('leave'); expect([await coins(), await coins(BOB)]).toEqual([90, 110]); expect((await line('look', BOB)).table.state.sides[0]).toBeNull(); await line('join'); await ready(); await later(50_000); await line('look'); await later(20_000); expect((await line('look')).table.state.sides[1]).toBeNull(); expect([await coins(), await coins(BOB), rows('wagers')]).toEqual([100, 100, 0]);
  });
  it('gives both their own back when both are gone at once', async () => { saved(100); saved(100, BOB); await both(); await ready(); expect(await coins()).toBe(90); await later(62_000); expect([await coins(), await coins(BOB), rows('wagers')]).toEqual([100, 100, 0]); });
  it('counts only the darts of the one whose turn it is', async () => { saved(100); saved(100, BOB); await both(); expect((await line('throw', EDNA, { spot: D1 })).table.state.darts).toEqual([]); await ready(); expect((await line('throw', BOB, { spot: D1 })).table.state.darts).toEqual([]); expect((await line('throw', EDNA, { spot: D1 })).table.state.darts).toHaveLength(1); });
});

describe('the slot machine', () => {
  const slots = (what: string, more = {}): Promise<Answer<Slots>> => ask('slots', what, more);
  it('takes the bet and pays the prize in one go', async () => {
    saved(100); await slots('join'); falls(0); const won = await slots('spin', { spot: 1 }); expect(won.table.state).toMatchObject({ pull: 1, stops: [0, 0, 0], sides: [{ bet: 20, back: 2000 }] }); expect(won.coins).toBe(2080); expect([rows('wagers'), rows('tallies')]).toEqual([0, 1]); expect(await coins()).toBe(2080);
    falls(1); const lost = await slots('spin', { spot: 2 }); expect(lost.table.state.sides[0]!.back).toBe(0); expect(lost.coins).toBe(2030); expect((await slots('look')).coins).toBe(2030);
  });
  it('pays a pull once, though it is looked at again, left and taken up again', async () => { saved(100); await slots('join'); falls(0); await slots('spin'); await slots('look'); await slots('leave'); await slots('join'); await slots('look'); expect(await coins()).toBe(1090); });
  it('stops when there is nothing left to bet, and not before', async () => { saved(10); await slots('join'); falls(1); expect((await slots('spin')).coins).toBe(0); expect((await slots('spin')).table.state.pull).toBe(1); saved(1000, BOB); net(-190, BOB); await slots('leave'); await slots('join', { who: BOB }); expect((await slots('spin', { who: BOB, spot: 1 })).coins).toBe(790); expect((await slots('spin', { who: BOB })).coins).toBe(780); });
  it('is pulled by the one who stands there, and watched by the rest', async () => { saved(100); saved(100, BOB); await slots('join'); expect((await slots('join', { who: BOB, at: 1 })).table.mine).toBe(-1); falls(0); expect((await slots('spin', { who: BOB })).table.state.pull).toBe(0); await slots('spin'); expect((await slots('look', { who: '' })).table.state.stops).toEqual([0, 0, 0]); });
});

describe('a long evening', () => {
  it('leaves every purse with exactly what was won and lost, and never less than nothing', async () => {
    const r = ((s) => () => (s = (s * 48271) % 2147483647) / 2147483647)(77); let now = 150, lost = 0; saved(now); await jack('join');
    for (let i = 0; i < 400; i++) {
      const what = ['deal', 'hit', 'stand', 'double', 'more', 'less'][Math.floor(r() * 6)], was = (await jack('look')).table.state, a = await jack(what), s = a.table.state.sides[0]!, o = was.sides[0]!;
      if (s.won !== null && !(o.won !== null && was.hand === a.table.state.hand)) { now += s.won; lost += s.won; expect(a.coins).toBe(now); }
      expect(a.coins).toBeGreaterThanOrEqual(0); expect(lost).toBeGreaterThanOrEqual(-150);
    }
    expect(now).not.toBe(150);
  });
});
