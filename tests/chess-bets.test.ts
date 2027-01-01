import tables from '../server/coins.sql?raw';
import { Ray } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action } from '../src/core/bindings';
import { pack, squareOf } from '../src/play/chess';
import { ASKS, type Match } from '../src/play/chessmatch';
import type { Play, Seen } from '../src/play/cointable';
import type { Seat } from '../src/player/seats';
import { chessChair } from '../src/world/props/chess-table';
import { FakeD1, FakeStorage, only } from './fake-worker';

vi.mock('../src/play/pays', async (real) => ({ ...await real<typeof import('../src/play/pays')>(), STAKES: [10, 20, 50] }));

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
interface Drawn { said: { head: string; lines: string[]; foot?: string } | null; plates: ({ says: string; lit: boolean } | null)[]; line: { moves: number[] }; bets: number[]; won: number | null; square: number; plate: number }
const drawn = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/play/chessview', async () => {
  const { Group, Vector3: V } = await import('three');
  return { NOTHING: { cursor: -1, picked: -1, can: [], advice: -1, into: null }, ChessView: class {
    group = new Group(); onPiece = null; onChips = null; said = null; plates = []; line = { moves: [] }; bets = [0, 0]; won = null; folded = false; moving = false; square = -1; plate = -1;
    constructor() { drawn.push(this); }
    world(): unknown { return new V(); } at(): unknown { return new V(); } lever(): unknown { return new V(); } pot(): unknown { return new V(); }
    show(l: never): void { this.line = l; } topple(): void {} mark(): void {} time(): void {} sits(): void {} say(s: never, p: never): void { this.said = s; this.plates = p; } write(): void {} update(): void {} tabbed(): boolean { return false; } fold(): void {}
    bet(ins: never, won: never): void { this.bets = ins; this.won = won; }
    under(): unknown { return { square: this.square, plate: this.plate }; }
  } };
});
// @ts-expect-error
const { default: server } = await import('../server/coins.js');
// @ts-expect-error
const { Tables } = await import('../server/tables.js');
const { Chessboard } = await import('../src/play/chessboard');

const KEY = 'a key nobody can guess', DAY = 86_400_000, WHO = ['google:42', 'discord:7'], NAMES = ['Fox', 'Owl'], mv = (s: string): number => pack({ from: squareOf(s.slice(0, 2)), to: squareOf(s.slice(2, 4)), into: null });
const key = (a: Action): string => ({ interact: 'E', use: 'R', drop: 'X', view: 'V', jump: 'Space', left: 'A', right: 'D', forward: 'W', back: 'S', subtitles: 'C' })[a as 'use'] ?? '?';
interface Room { ctx: { storage: FakeStorage }; it: { alarm(): Promise<void>; play(a: unknown): Promise<unknown> } }
let d1: FakeD1, env: Record<string, unknown>, rooms: Map<string, Room>;
const purse = (i: number, n: number, grown = true): void => { d1.db.exec(`INSERT OR REPLACE INTO purses (door, coins, seen, day, today) VALUES ('${WHO[i]}', ${n}, 0, 0, 0)`); if (grown) d1.db.exec(`INSERT OR IGNORE INTO grown VALUES ('${WHO[i]}', 1)`); };
const post = async (path: string, body: unknown): Promise<unknown> => (await server.fetch(new Request(`https://coins.test${path}`, { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) }), env)).json();
const coinsOf = async (i: number): Promise<number> => ((await post('/look', { who: WHO[i] })) as { coins: number }).coins;
const count = (table: string): number => (d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10, 12), toFake: ['Date'] }); vi.stubGlobal('Worker', undefined); drawn.length = 0;
  rooms = new Map(); d1 = new FakeD1(tables); for (const i of [0, 1]) purse(i, 1000);
  const open = (name: string): Room => { const ctx = { storage: new FakeStorage() }, room = { ctx, it: new Tables(ctx, env) }; rooms.set(name, room); return room; };
  env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async () => true }), TABLES: { idFromName: (n: string) => n, get: (n: string) => ({ play: (a: unknown) => (rooms.get(n) ?? open(n)).it.play(a) }) } };
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function club() {
  const chairs = [0, 1].map((i): Seat => ({ id: i, x: chessChair(i).x, y: 0.45, z: chessChair(i).z, yaw: 0, tail: 1, width: 0.2, front: 0.2, arm: 0, occupant: null }));
  const guests = NAMES.map((_, i) => ({ x: chairs[i].x, z: chairs[i].z, floor: 0, present: true, hands: null, seat: null as Seat | null, interact(): void { this.seat = null; } }));
  const lost = [false, false], signed = [true, true], asked: Play[][] = [[], []], boards: InstanceType<typeof Chessboard>[] = [], online = [true, true], flying = new Set<Promise<unknown>>();
  for (const i of [0, 1]) boards.push(new Chessboard({
    mats: {}, sounds: { noise() {} }, players: guests, me: () => guests[i], seats: chairs, nameOf: (k: number) => NAMES[k], key, held: () => false,
    session: { online: true, askChess: (what: number, spot: number) => { if (online[1]) boards[0].asked(1, what, spot); }, showChess: (m: Match) => { if (online[1]) boards[1].hear(structuredClone(m)); } },
    bank: { get signedIn() { return signed[i]; }, counts() {}, lays() {}, plays: (p: Play) => { const answer = (async () => { asked[i].push(p); if (lost[i] || !signed[i]) return null; return await post('/table', { who: WHO[i], room: 'ABC234', ...p }) as { coins: number; table: Seen }; })(); flying.add(answer); void answer.finally(() => flying.delete(answer)); return answer; } },
  } as never, () => i === 0));
  const views = drawn.slice(-2) as Drawn[], away = [false, false];
  const go = async (s: number): Promise<void> => {
    for (let t = 0; t < s; t += 0.1) {
      vi.setSystemTime(Date.now() + 100);
      for (const r of rooms.values()) if (r.ctx.storage.alarm !== null && r.ctx.storage.alarm <= Date.now()) { r.ctx.storage.alarm = null; await r.it.alarm(); }
      boards.forEach((b, i) => { if (!away[i]) b.update(0.1, i === 0); });
      await new Promise((r) => { setTimeout(r, 0); });
      await Promise.all(flying);
    }
  };
  const sit = async (...who: number[]): Promise<void> => { for (const i of who) { guests[i].seat = chairs[i]; boards[0].update(0.01, true); boards[i].sit(); } await go(1.5); };
  const press = async (i: number, ...a: Action[]): Promise<void> => { for (const x of a) { boards[i].act(x); await go(0.5); } };
  const click = (i: number, s: string): void => { views[i].square = squareOf(s); boards[i].point(new Ray(), true, false); boards[i].press(false); };
  const moves = async (s: string, from = 0): Promise<void> => { for (const [k, m] of s.split(' ').entries()) { const i = (k + from) % 2; click(i, m.slice(0, 2)); click(i, m.slice(2, 4)); await go(0.5); } };
  const card = (i: number): string => [views[i].said?.head, ...(views[i].said?.lines ?? []), views[i].said?.foot].join(' | ');
  const start = async (): Promise<void> => { await sit(0, 1); await press(0, 'interact'); await press(1, 'interact'); };
  const gets = (i: number): void => { boards[i].leave(); guests[i].seat = null; };
  return { boards, guests, chairs, views, asked, lost, signed, away, online, go, sit, press, click, moves, card, start, gets };
}
const FOOLS = 'f2f3 e7e5 g2g4 d8h4';

describe('chess for coins', () => {
  it('takes the same from both when both are ready, and gives it all to the winner', async () => {
    const c = club(); await c.sit(0, 1); expect(c.card(0)).toContain('Press E to play Owl | 10 coins each'); expect(c.card(0)).toContain('You have 1,000 coins.'); await c.press(0, 'right'); expect(c.card(1)).toContain('20 coins each'); await c.press(0, 'interact'); expect(c.card(1)).toContain('Fox is ready | Press E to play for 20 coins'); expect(c.views[1].bets).toEqual([20, 0]);
    await c.press(1, 'interact'); expect([await coinsOf(0), await coinsOf(1)]).toEqual([980, 980]); expect(c.views[0].bets).toEqual([20, 20]); await c.moves(FOOLS); expect(c.card(0)).toContain('Owl wins | Checkmate'); expect(c.card(1)).toContain('You win 40 coins | Checkmate'); expect(c.views[0].won).toBe(1); expect([await coinsOf(0), await coinsOf(1)]).toEqual([980, 1020]); expect(count('wagers')).toBe(0); expect(c.card(1)).toContain('1 to 0 so far');
  });
  it('gives both back in a draw', async () => { const c = club(); await c.start(); await c.moves('e2e4 e7e5'); await c.press(0, 'use'); expect(c.card(1)).toContain('Fox'); await c.press(1, 'use'); expect(c.card(0)).toContain('A draw | You agreed on it | Both bets go back.'); expect([await coinsOf(0), await coinsOf(1)]).toEqual([1000, 1000]); });
  it('shows a move at once, before the server has answered, and once only after', async () => {
    const c = club(); await c.start(); c.click(0, 'e2'); c.click(0, 'e4'); expect(c.views[0].line.moves).toEqual([mv('e2e4')]); expect(c.views[1].line.moves).toEqual([]); await c.go(0.5); expect(c.views.map((v) => v.line.moves)).toEqual([[mv('e2e4')], [mv('e2e4')]]); expect(c.asked[0].filter((p) => p.what === 'move')).toHaveLength(1);
  });
  it('makes the move again by itself when it was lost on the way', async () => { const c = club(); await c.start(); c.lost[0] = true; c.click(0, 'e2'); c.click(0, 'e4'); await c.go(1); expect(c.card(0)).toContain('One moment'); c.lost[0] = false; await c.go(9); expect(c.views.map((v) => v.line.moves)).toEqual([[mv('e2e4')], [mv('e2e4')]]); expect(c.card(0)).toContain('Owl is thinking'); });
  it('is lost by getting up in the middle, and the other one is told', async () => {
    const c = club(); await c.start(); await c.moves('e2e4 e7e5'); c.gets(1); await c.go(6); expect(c.card(0)).toContain('Owl got up | You win 20 coins'); expect([await coinsOf(0), await coinsOf(1)]).toEqual([1010, 990]); await c.go(21); expect(c.card(0)).toContain('Bets begin when a guest sits down.');
  });
  it('is only called off before each has moved', async () => { const c = club(); await c.start(); await c.moves('e2e4'); c.gets(1); await c.go(6); expect(c.card(0)).toContain('Owl got up | The bets go back'); expect([await coinsOf(0), await coinsOf(1)]).toEqual([1000, 1000]); });
  it('waits a minute for somebody whose connection broke, and then pays the one who stayed', async () => {
    const c = club(); await c.start(); await c.moves('e2e4 e7e5'); c.away[1] = true; c.guests[1].seat = null; await c.go(20); expect(c.card(0)).toContain('Owl has left | Wait a minute for them'); expect(await coinsOf(0)).toBe(990); await c.go(50); expect(c.card(0)).toContain('Owl got up | You win 20 coins'); expect(await coinsOf(0)).toBe(1010);
  });
  it('takes nothing from anybody when both connections broke', async () => { const c = club(); await c.start(); await c.moves('e2e4 e7e5'); c.away[0] = c.away[1] = true; await c.go(75); expect([await coinsOf(0), await coinsOf(1)]).toEqual([1000, 1000]); expect(count('wagers')).toBe(0); });
  it('goes on for somebody who looks at another window', async () => { const c = club(); await c.start(); await c.moves('e2e4 e7e5'); c.away[0] = true; for (let i = 0; i < 90; i++) { c.boards[0].hush(1); await c.go(1); } expect(c.views[1].bets).toEqual([10, 10]); expect(await coinsOf(1)).toBe(990); });
  it('ends when the flag falls, though nobody touches anything', async () => {
    const c = club(); await c.sit(0, 1); await c.press(0, 'back', 'back', 'interact'); await c.press(1, 'interact'); await c.moves('e2e4 e7e5'); await c.go(183); expect(c.card(1)).toContain('You win 20 coins | Time ran out'); expect(c.card(0)).toContain('Owl wins | Your time ran out'); expect(await coinsOf(1)).toBe(1010);
  });
  it('is a warm-up for one, which never costs a coin', async () => { const c = club(); await c.sit(0); expect(c.card(0)).toContain('Bets begin when a guest sits down.'); await c.moves('e2e4'); await c.go(2); expect(c.views[0].line.moves).toEqual([mv('e2e4')]); expect(c.asked[0].some((p) => p.what === 'move')).toBe(false); await c.sit(1); await c.press(0, 'use'); expect(c.views[0].line.moves).toEqual([]); expect(c.card(0)).toContain('to play Owl'); });
  it('asks the one who warms up before anybody else joins, and keeps their game until they say yes', async () => {
    const c = club(); await c.sit(0); await c.moves('e2e4'); await c.sit(1); expect(c.card(0)).toContain('Owl wants to play | R plays them, X says not now'); expect(c.views[0].plates.map((p) => p?.says)).toEqual(['Choose', 'Play them', 'Not now', 'Get up', 'Change view']); expect(c.views.map((v) => v.line.moves)).toEqual([[mv('e2e4')], [mv('e2e4')]]);
    expect(c.card(1)).toContain('Fox is playing | Wait for their answer'); expect(c.views[1].plates.map((p) => p?.says)).toEqual([undefined, undefined, undefined, 'Get up', 'Change view']); expect(c.asked[1].some((p) => p.what === 'join')).toBe(false);
    await c.press(0, 'use'); await c.go(1); expect(c.views[0].line.moves).toEqual([]); expect(c.card(1)).toContain('Press E to play Fox'); expect(c.asked[1].some((p) => p.what === 'join')).toBe(true);
  });
  it('goes on alone after a no, tells the newcomer so, and asks once more when that game is over', async () => {
    const c = club(); await c.sit(0); await c.moves('e2e4'); await c.sit(1); await c.press(0, 'drop'); expect(c.card(0)).not.toContain('wants to play'); expect(c.card(1)).toContain('Not just now | Fox plays on alone'); expect(c.views[1].line.moves).toEqual([mv('e2e4')]);
    await c.press(0, 'drop'); expect(c.views[0].line.moves).toEqual([]); expect(c.card(0)).toContain('Owl wants to play'); await c.press(0, 'drop'); c.gets(1); await c.go(0.5); expect(c.card(0)).toContain('Your turn'); await c.sit(1); expect(c.card(0)).toContain('to play Owl');
  });
  it('does not take the key that was changing the level for a yes', async () => {
    const c = club(); await c.sit(0); await c.moves('e2e4'); c.guests[1].seat = c.chairs[1]; c.boards[0].update(0.01, true); c.boards[1].sit(); await c.press(0, 'use'); expect(c.views[0].line.moves).toEqual([mv('e2e4')]); await c.go(1); await c.press(0, 'use'); expect(c.views[0].line.moves).toEqual([]);
  });
  it('leaves the board to the newcomer when the one who was asked gets up', async () => { const c = club(); await c.sit(0); await c.moves('e2e4'); await c.sit(1); c.gets(0); await c.go(0.5); expect(c.views[1].line.moves).toEqual([]); expect(c.card(1)).toContain('Bets begin when a guest sits down.'); });
  it('knows who plays whom for coins, and only while they do', async () => { const c = club(), against = (): boolean => c.boards[0].playsForCoins(c.guests[1] as never); await c.sit(0, 1); expect(against()).toBe(false); await c.press(0, 'interact'); await c.press(1, 'interact'); expect(against()).toBe(true); expect(c.boards[0].playsForCoins(c.guests[0] as never)).toBe(false); await c.moves(FOOLS); expect(against()).toBe(false); });
  it('begins nothing while the cashier is out, and goes on by itself', async () => { const c = club(); c.lost[0] = c.lost[1] = true; await c.sit(0, 1); await c.press(0, 'interact'); await c.press(1, 'interact'); await c.moves('e2e4'); expect(c.card(0)).toContain('The cashier is not answering'); expect(c.views[0].line.moves).toEqual([]); c.lost[0] = c.lost[1] = false; await c.go(22); expect(c.card(0)).toContain('Press E to play Owl | 10 coins each'); await c.press(0, 'interact'); await c.press(1, 'interact'); await c.moves(FOOLS); expect(await coinsOf(1)).toBe(1010); });
  it('is never dealt by the room itself while the server does it', async () => { const c = club(); await c.sit(0, 1); c.boards[0].asked(1, ASKS.indexOf('ready')); c.boards[0].asked(0, ASKS.indexOf('ready')); await c.go(0.5); expect(c.card(0)).toContain('to play Owl'); });
  it('takes from neither when one of them no longer has it', async () => { purse(0, 100); purse(1, 10); const c = club(); await c.sit(0, 1); await c.press(0, 'interact'); purse(1, 0); await c.press(1, 'interact'); expect(await coinsOf(0)).toBe(100); expect(count('wagers')).toBe(0); expect(c.views[0].bets[1]).toBe(0); });
  it('asks for their age and their name first', async () => {
    purse(0, 100); purse(1, 100); d1.db.exec('DELETE FROM grown'); d1.db.exec(`INSERT INTO grown VALUES ('${WHO[0]}', 1)`); const c = club(); await c.sit(0, 1); expect(c.card(1)).toContain('Are you 18 or older?'); expect(c.card(0)).toContain('Owl cannot bet yet'); await c.press(1, 'interact'); expect(c.card(1)).toContain('You have 100 coins.');
    const d = club(); d.signed[1] = false; await d.sit(0, 1); expect(d.card(1)).toContain('Sign in to play'); expect(d.views[1].plates[3]).toMatchObject({ says: 'Get up' });
  });
  it('stops after 100 coins from the same person in one day, and says why', async () => {
    purse(0, 500); purse(1, 500); d1.db.exec(`INSERT INTO pairs VALUES ('${WHO[1]}', '${WHO[0]}', ${Math.floor(Date.now() / DAY)}, 90)`); const c = club(); await c.sit(0, 1); expect(c.views[0].plates[1]).toMatchObject({ says: 'Bet 10', lit: false }); await c.press(0, 'interact'); await c.press(1, 'interact'); await c.moves(FOOLS); expect([await coinsOf(0), await coinsOf(1)]).toEqual([490, 510]); expect(c.card(1)).toContain('You win 20 coins'); expect(c.card(1)).toContain('100 coins have changed hands');
  });
});
