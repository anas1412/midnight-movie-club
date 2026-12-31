import tables from '../server/coins.sql?raw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dealer } from '../src/play/cards';
import { STAKES } from '../src/play/pays';
import { SPOTS, TOP, type Wheel } from '../src/play/wheel';
import type { Match } from '../src/play/legs';
import { MACHINES, type Slots } from '../src/play/reels';
import { FakeD1, FakeStorage, only } from './fake-worker';

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server } = await import('../server/coins.js');
// @ts-expect-error
const { isPlay, PLAYS, tableIn } = await import('../server/plays.js');
// @ts-expect-error
const { Tables } = await import('../server/tables.js');

const KEY = 'a key nobody can guess', EDNA = 'google:42', BOB = 'discord:7', RED = SPOTS.findIndex((s) => s.says === 'Red');
interface Answer<T> { coins: number; table: { state: T } }
interface Room { play(a: unknown): Promise<unknown> }
let d1: FakeD1, env: Record<string, unknown>, rooms: Map<string, Room>;
const post = (body: Record<string, unknown>): Promise<Response> => server.fetch(new Request('https://coins.test/table', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ who: EDNA, room: 'ABC234', at: 0, spot: 0, ...body }) }), env);
const ask = async <T>(game: string, what: string, more = {}): Promise<Answer<T>> => (await post({ game, what, ...more })).json() as Promise<Answer<T>>;
const saved = (n: number, who = EDNA): void => { d1.db.exec(`INSERT INTO purses (door, coins, seen, day, today) VALUES ('${who}', ${n}, 0, 0, 0)`); d1.db.exec(`INSERT INTO grown VALUES ('${who}', 0)`); };

beforeEach(() => {
  rooms = new Map(); d1 = new FakeD1(tables);
  const room = (n: string): Room => { const r = rooms.get(n) ?? new Tables({ storage: new FakeStorage() }, env) as Room; rooms.set(n, r); return r; };
  env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async () => true }), TABLES: { idFromName: (n: string) => n, get: (n: string) => ({ play: (a: unknown) => room(n).play(a) }) } };
});

describe('the last coin in the purse', () => {
  it('is enough for a hand of blackjack', async () => { saved(1); await ask('blackjack', 'join'); expect((await ask<{ hand: number; sides: ({ bet: number } | null)[] }>('blackjack', 'deal')).table.state).toMatchObject({ hand: 1, sides: [{ bet: 1 }, null, null, null] }); });
  it('is enough for the wheel', async () => { saved(1); await ask('roulette', 'join'); await ask('roulette', 'put', { spot: RED }); const s = (await ask<Wheel>('roulette', 'ready')); expect(s.table.state.rolling).toBe(true); expect(s.coins).toBe(0); });
  it('is enough for a pull', async () => { saved(1); await ask('slots', 'join'); expect((await ask<Slots>('slots', 'spin')).table.state).toMatchObject({ pull: 1, sides: [{ bet: 1 }] }); });
  it('is enough against another player, at darts and at chess', async () => {
    saved(2); saved(2, BOB);
    for (const game of ['darts', 'chess']) { await ask(game, 'join'); await ask(game, 'join', { who: BOB, at: 1 }); await ask(game, 'ready'); await ask(game, 'ready', { who: BOB, at: 1 }); }
    expect(d1.db.prepare('SELECT COUNT(*) AS n FROM wagers').get()).toEqual({ n: 4 }); expect((await ask<Match>('darts', 'look')).coins).toBe(0);
  });
});

it('turns down a page from before, whose bets had other numbers', async () => { saved(100); await ask('slots', 'join'); expect(isPlay({ game: 'slots', what: 'pull', at: 0, spot: 0 })).toBe(false); expect(await ask<Slots>('slots', 'pull')).toMatchObject({ coins: 100, table: { state: { pull: 0 } } }); });

it('pays twenty-one three to two in whole coins, never less', () => {
  const back = (more: number): number => { const d = new Dealer(() => 5, () => [2, 3, 4, 7, 12, 8, 0]); d.seat([true, false, false, false]); const s = d.table.sides[0]!; s.chips = 100; for (let i = 0; i < more; i++) d.move(0, 'more'); d.move(0, 'deal'); return s.won!; };
  expect(STAKES.map((_, i) => back(i))).toEqual([2, 8, 15, 30, 75]);
});

it('goes up the bets at the wheel and down again, one key each way', async () => {
  saved(500); await ask('roulette', 'join'); const on = async (what: string): Promise<number> => (await ask<Wheel>('roulette', what, { spot: RED })).table.state.sides[0]!.bets[0]?.[1] ?? 0, seen: number[] = [];
  for (const what of [...Array<string>(6).fill('put'), ...Array<string>(5).fill('take')]) seen.push(await on(what)); expect(seen).toEqual([1, 5, 10, 20, 50, 50, 20, 10, 5, 1, 0]); expect(TOP).toBe(50);
});
it('knows two slot machines and one of everything else, and gives each its own table', async () => {
  const play = { game: 'slots', what: 'look', at: 0, spot: 0 }; expect(PLAYS.slots.many).toBe(MACHINES); expect([undefined, 0, 1, 2, -1, 0.5, '1'].map((nth) => isPlay({ ...play, nth }))).toEqual([true, true, true, false, false, false, false]); expect(isPlay({ ...play, game: 'roulette', nth: 1 })).toBe(false);
  expect([tableIn({ room: 'ABCDEF' }, 'x'), tableIn({ room: 'ABCDEF', nth: 1 }, 'x'), tableIn({ room: '', nth: 1 }, 'x'), tableIn({ room: '', nth: 0 }, 'x')]).toEqual(['ABCDEF', 'ABCDEF:2', 'alone:x:2', '']);
});
