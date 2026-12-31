import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Ray, RingGeometry, Vector3 } from 'three';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action } from '../src/core/bindings';
import { isMessage } from '../src/net/protocol';
import type { Seat } from '../src/player/seats';
import { canEverMate, follow, fromFen, further, legal, men, MOST_PACKED, nameOf, newLine, now, pack, play, squareOf, start, tooFew, unpack, written, type Kind, type Line, type Position } from '../src/play/chess';
import { choose, LEVELS, ponder } from '../src/play/chesshouse';
import { Arbiter, ASKS, colourAt, emptyMatch, isMatch, lineOf, mayAsk, turnOf, type Ask, type Match } from '../src/play/chessmatch';
import { CARD, DEEP, lookFrom, mustShow, onScreen, ROW, zoomFor } from '../src/play/chesslook';
import { ChessView, NOTHING, placeOf } from '../src/play/chessview';
import { tellChess, chessPlates, tellPiece, timeOf, type Eye } from '../src/play/chesswords';
import type { Play, Seen } from '../src/play/cointable';
import { CHESS, chessChair } from '../src/world/props/chess-table';
import { rules } from '../server/games/chess.js';

vi.mock('../src/play/pays', async (real) => ({ ...await real<typeof import('../src/play/pays')>(), STAKES: [10, 20, 50] }));

const mv = (says: string): number => pack({ from: squareOf(says.slice(0, 2)), to: squareOf(says.slice(2, 4)), into: (says[4] as Kind | undefined) ?? null });
const said = (n: number): string => { const { from, to, into } = unpack(n); return `${nameOf(from)}${nameOf(to)}${into ?? ''}`; };
const game = (moves: string, from?: string): Line => moves.split(' ').filter(Boolean).reduce((l, m) => { const next = further(l, mv(m)); if (!next) throw new Error(`${m} is not allowed`); return next; }, newLine(from ? fromFen(from) : start()));
const count = (p: Position, deep: number): number => (deep === 0 ? 1 : legal(p).reduce((n, m) => n + count(play(p, m), deep - 1), 0));
const goes = (fen: string, from: string): string[] => legal(fromFen(fen)).map(said).filter((m) => m.startsWith(from)).map((m) => m.slice(2)).sort();
const FOOLS = 'f2f3 e7e5 g2g4 d8h4';

describe('the moves', () => {
  it.each([
    ['at the start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3, 8902], ['with castling and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 2, 2039],
    ['with pawns taken in passing', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238], ['with promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467], ['with checks uncovered', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 2, 1486],
  ])('are as many as everybody else has counted, %s', (_n, fen, deep, many) => { expect(count(fromFen(fen), deep)).toBe(many); });
  it('let a pawn be taken in passing at once and never later', () => {
    const l = game('e2e4 a7a6 e4e5 d7d5'); expect(l.can.map(said)).toContain('e5d6'); const q = further(l, mv('e5d6'))!; expect(now(q).board[squareOf('d5')]).toBe(0); expect(men(q).filter((m) => m.at < 0)).toHaveLength(1);
    expect(game('e2e4 a7a6 e4e5 d7d5 h2h3 h7h6').can.map(said)).not.toContain('e5d6');
  });
  it('let the king castle only when he, the rook and the way are free, and not out of, through or into check', () => {
    expect(goes('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1')).toEqual(['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1']);
    expect(goes('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1', 'e1')).toEqual(['d1', 'e2', 'f1']); expect(goes('3rk3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1')).not.toContain('c1'); expect(goes('1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1')).toContain('c1'); expect(goes('6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1')).not.toContain('g1'); expect(goes('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'e1')).not.toContain('g1');
    expect(goes('4k3/8/8/8/8/8/8/RN2K1NR w KQ - 0 1', 'e1')).not.toContain('g1');
    const l = game('e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1'); expect(men(l).filter((m) => m.colour === 0 && 'kr'.includes(m.kind)).map((m) => nameOf(m.at)).sort()).toEqual(['a1', 'f1', 'g1']);
    expect(game('h2h4 a7a6 h1h3 a6a5 h3h1 a5a4 g1f3 a4a3 g2g3 b7b6 f1g2 b6b5').can.map(said)).not.toContain('e1g1');
  });
  it('are packed into one number, small enough for the server', () => { for (const m of ['a1h8', 'h7h8n', 'a7a8q', 'e2e4']) expect(said(mv(m))).toBe(m); expect(MOST_PACKED).toBeLessThan(32768); });
  it('are written down the way players write them', () => {
    const notes = (l: Line): string[] => l.moves.map((_, i) => written(l, i));
    expect(notes(game(FOOLS))).toEqual(['f3', 'e5', 'g4', 'Qh4#']); expect(notes(game('e2e4 d7d5 e4d5 d8d5 b1c3 d5e5'))).toEqual(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+']);
    expect(notes(game('b1d2', '4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1'))).toEqual(['Nbd2']); expect(notes(game('a1a3', '4k3/8/8/R7/8/8/8/R3K3 w - - 0 1'))).toEqual(['R1a3']); expect(notes(game('a7a8q', '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'))).toEqual(['a8=Q+']);
    expect(notes(game('e1c1', '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'))).toEqual(['O-O-O']);
  });
});

describe('a game of chess', () => {
  it('ends in mate, stalemate, with too little left, the third time round, or after fifty quiet moves', () => {
    expect(game(FOOLS).finish).toBe('mate'); expect(further(game(FOOLS), mv('a2a3'))).toBeNull(); expect(game('g5g6', '7k/8/8/6Q1/8/8/8/K7 w - - 0 1').finish).toBe('stalemate'); expect(game('e1d2', '7k/8/8/8/8/8/3p4/4K3 w - - 0 1').finish).toBe('material');
    const round = 'g1f3 g8f6 f3g1 f6g8 '; expect(game(round).finish).toBeNull(); expect(game(round + round).finish).toBe('thrice'); expect(game('a1a2', '7k/8/8/8/8/8/8/R3K3 w - - 99 80').finish).toBe('fifty');
  });
  it('is over when nobody could win, and not before', () => {
    const few = (fen: string): boolean => tooFew(fromFen(`${fen} w - - 0 1`).board);
    expect(['8/8/4k3/8/8/4K3/8/8', '8/8/4k3/8/8/4KN2/8/8', '8/8/4kb2/8/8/4KB2/8/8'].map(few)).toEqual([true, true, false]); expect(['8/8/4k3/8/8/4KP2/8/8', '8/8/4k3/8/8/4KNN1/8/8', '8/8/4kn2/8/8/4KB2/8/8', '8/8/4k3/8/8/4KR2/8/8'].map(few)).toEqual([false, false, false, false]);
    expect(canEverMate(fromFen('8/8/4kq2/8/8/4K3/8/8 w').board, 0)).toBe(false); expect(canEverMate(fromFen('8/8/4kq2/8/8/4KP2/8/8 w').board, 0)).toBe(true);
  });
  it('is followed move by move, and forgets nothing when it goes back', () => { const all = ['e2e4', 'e7e5', 'g1f3'].map(mv); expect(follow(all)!.moves).toEqual(all); expect(follow(all.slice(0, 1))!.can).toHaveLength(20); expect(follow([mv('d2d4')])!.moves).toEqual([mv('d2d4')]); expect(follow([mv('e2e5')])).toBeNull(); expect(follow([])!.can).toHaveLength(20); });
});

describe('the partner while you wait', () => {
  const at = (fen: string, level: number): string => { let t = 0; return said(choose(fromFen(fen), level, [], () => (t += 5), () => 0.5)); };
  it('mates when it can and takes what is given away', () => { for (const level of [0, 1, 2]) { expect(at('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', level)).toBe('a1a8'); expect(at('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', level)).toBe('e4d5'); } });
  it('sees two moves ahead when it is sharp', () => { expect(ponder(fromFen('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1'), 4)[0].score).toBeGreaterThan(29000); });
  it('always moves by the rules, and stops thinking in time', () => { let l = newLine(), t = 0; for (let i = 0; i < 24 && !l.finish; i++) { const n = choose(now(l), i % LEVELS.length, l.seen, () => (t += 40), () => 0.3); expect(l.can).toContain(n); l = further(l, n)!; } expect(l.moves.length).toBeGreaterThan(20); });
});

const pair = (): Arbiter => { const a = new Arbiter(); a.seat([true, true]); for (const s of a.match.sides) s!.chips = 1000; return a; };
const two = (stake?: 20 | 50): Arbiter => { const a = pair(); if (stake) a.move(0, 'more'); if (stake === 50) a.move(0, 'more'); a.move(0, 'ready'); a.move(1, 'ready'); return a; };
const plays = (a: Arbiter, moves: string): void => { for (const m of moves.split(' ')) expect(a.move(turnOf(a.match), 'move', mv(m)), m).toBe(true); };

describe('a match for two', () => {
  it('begins when both are ready, each putting in the same', () => {
    const a = pair(); expect(a.move(0, 'move', mv('e2e4'))).toBe(false); a.move(0, 'ready'); expect(a.match.on).toBe(false); a.move(1, 'more'); expect(a.match.sides[0]!.ready).toBe(false);
    a.move(0, 'ready'); a.move(1, 'ready'); expect(a.match).toMatchObject({ on: true, game: 1, stake: 20, left: [600, 600], sides: [{ chips: 980, bet: 20, back: null }, { chips: 980, bet: 20 }] }); expect(a.move(0, 'less')).toBe(false); expect(a.move(1, 'move', mv('e7e5'))).toBe(false);
  });
  it('asks both again when the clock is changed, and has four clocks to choose from', () => { const a = pair(); a.move(1, 'ready'); a.move(0, 'longer'); expect(a.match).toMatchObject({ minutes: 30, sides: [{ ready: false }, { ready: false }] }); expect(mayAsk(a.match, 0, 'longer')).toBe(false); a.move(0, 'ready'); a.move(1, 'ready'); expect(a.match.left).toEqual([1800, 1800]); });
  it('gives both bets to the winner, and white to the other one next time', () => { const a = two(20); plays(a, FOOLS); expect(a.match).toMatchObject({ on: false, ends: { how: 'mate', won: 1 }, sides: [{ back: 0, chips: 980, wins: 0 }, { back: 40, chips: 1020, wins: 1 }] }); a.move(0, 'ready'); a.move(1, 'ready'); expect(a.match).toMatchObject({ game: 2, white: 1, moves: [], ends: null }); expect([turnOf(a.match), colourAt(a.match, 1)]).toEqual([1, 0]); });
  it('gives both their own back in a draw, agreed on or not', () => {
    const a = two(); plays(a, 'e2e4 e7e5'); a.move(0, 'draw'); expect(a.move(0, 'draw')).toBe(false); plays(a, 'g1f3'); expect(a.match.offer).toBe(0); plays(a, 'b8c6'); expect(a.match.offer).toBe(-1); a.move(1, 'draw'); a.move(0, 'draw'); expect(a.match).toMatchObject({ ends: { how: 'agreed', won: -1 }, sides: [{ back: 10, chips: 1000 }, { back: 10, chips: 1000 }] });
    const b = two(); plays(b, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'); expect(b.match.ends).toEqual({ how: 'thrice', won: -1 });
  });
  it('runs only the clock of whoever must move, and is lost when it runs out', () => {
    const a = two(); plays(a, 'e2e4'); a.tick(100); expect(a.match.left).toEqual([600, 500]); expect(a.rest).toBe(500); plays(a, 'e7e5'); expect(a.tick(599)).toBe(false); expect(a.tick(2)).toBe(true); expect(a.match).toMatchObject({ on: false, ends: { how: 'time', won: 1 } }); expect(a.rest).toBeNull(); expect(a.tick(5)).toBe(false);
  });
  it('is not won on time by somebody who has nothing left to win with', () => { const a = two(); plays(a, 'e2e4 e7e5'); const bare = '8/8/4k3/8/8/4KQ2/8/8 w - - 0 1'; const l = lineOf(a.match); l.positions[l.positions.length - 1] = fromFen(bare); a.tick(601); expect(a.match.ends).toEqual({ how: 'unwinnable', won: -1 }); l.positions.length = 1; follow([]); });
  it('is lost by resigning or getting up, but called off before both have moved', () => {
    const a = two(); plays(a, 'e2e4 e7e5'); a.move(1, 'resign'); expect(a.match).toMatchObject({ ends: { how: 'resign', won: 0 }, sides: [{ chips: 1010 }, { chips: 990 }] });
    const b = two(); plays(b, 'e2e4'); b.move(1, 'resign'); expect(b.match).toMatchObject({ ends: { how: 'off', won: -1 }, sides: [{ chips: 1000, back: 10 }, { chips: 1000, back: 10 }] });
    const c = two(); plays(c, 'e2e4 e7e5'); c.seat([true, false]); expect(c.match).toMatchObject({ on: false, moves: [], ends: null, sides: [{ chips: 1010, bet: 0, back: null }, null] });
  });
  it('cannot be entered with less than the bet, and the bet comes down to what both have', () => { const a = two(50); a.match.sides[0]!.chips = 10; plays(a, FOOLS); expect(a.match.stake).toBe(10); a.match.sides[0]!.chips = 5; expect([mayAsk(a.match, 0, 'ready'), mayAsk(a.match, 1, 'ready')]).toEqual([false, true]); });
  it('goes on in other hands where it was', () => { const a = two(); plays(a, 'e2e4'); a.tick(7); const b = new Arbiter().load(JSON.parse(JSON.stringify(a.save())) as Match); expect(b.match).toEqual(a.match); plays(b, 'e7e5'); expect(a.match.moves).toHaveLength(1); });
  it('is only a warm-up for one, and starts fresh with the second', () => { const a = new Arbiter(); a.seat([false, true]); expect(a.match.white).toBe(1); expect(a.move(1, 'ready')).toBe(false); plays(a, 'e2e4 e7e5'.split(' ')[0]); a.move(1, 'move', mv('e7e5')); expect(a.match.moves).toHaveLength(2); a.move(1, 'again'); expect(a.match.moves).toEqual([]); a.move(1, 'move', mv('d2d4')); a.seat([true, true]); expect(a.match).toMatchObject({ moves: [], white: 0, game: 0 }); });
  it('counts how often the others should look again', () => { const a = pair(); expect(a.move(1, 'stir')).toBe(true); expect(a.match).toMatchObject({ look: 1, on: false }); });
});

describe('what is sent about chess', () => {
  it('is believed only when it could have been played', () => {
    const a = two(); plays(a, 'e2e4 e7e5'); const good = (): Match => JSON.parse(JSON.stringify(a.match)) as Match; expect(isMessage({ t: 'chess', match: good() })).toBe(true); expect(isMatch(emptyMatch())).toBe(true);
    for (const bad of [null, {}, { ...good(), moves: [mv('e2e5')] }, { ...good(), moves: 'e4' }, { ...good(), moves: [5 * 4096] }, { ...good(), sides: [null, good().sides[1]] }, { ...good(), sides: [good().sides[0]] }, { ...good(), stake: 500 }, { ...good(), minutes: 1 }, { ...good(), left: [1, -1] }, { ...good(), left: [1, null] }, { ...good(), offer: 2 }, { ...good(), white: 2 }, { ...good(), look: -1 }, { ...good(), look: 'x' }, { ...good(), ends: { how: 'mate', won: 0 } }, { ...good(), on: false, ends: { how: 'magic', won: 0 } }]) expect(isMatch(bad)).toBe(false);
    for (const [what, spot] of [[0, 0], [ASKS.length - 1, MOST_PACKED]]) expect(isMessage({ t: 'chessmove', what, spot })).toBe(true); for (const [what, spot] of [[-1, 0], [ASKS.length, 0], [5, MOST_PACKED + 1], [5, 1.5], [5, -1]]) expect(isMessage({ t: 'chessmove', what, spot })).toBe(false);
  });
});

describe('the server\u2019s side of it', () => {
  it('says what is staked and what comes back', () => {
    const h = rules.make(); expect([rules.join(h, 1), rules.join(h, 1), rules.join(h, 4), rules.join(h, 0)]).toEqual([1, -1, -1, 0]); expect(rules.playing(h.match, 0)).toBeNull(); for (const side of h.match.sides) side!.chips = 100; expect(rules.asks).toEqual(['ready', 'more', 'less', 'longer', 'shorter', 'move', 'resign', 'draw']);
    rules.move(h, 0, 'ready', 0); rules.move(h, 1, 'ready', 0); expect(rules.playing(h.match, 0)).toEqual({ hand: 1, staked: 10, over: false, back: 0 }); plays(h, 'e2e4 e7e5'); expect(rules.giveUp(h, 0)).toBe(true); expect([0, 1].map((i) => rules.playing(h.match, i))).toEqual([{ hand: 1, staked: 10, over: true, back: 0 }, { hand: 1, staked: 10, over: true, back: 20 }]);
    rules.drop(h, 0); expect(rules.playing(h.match, 1)).toBeNull();
  });
  it('knows no warm-up', () => { const h = rules.make(); rules.join(h, 0); expect(rules.move(h, 0, 'move', mv('e2e4'))).toBe(false); });
});

const key = (a: Action): string => ({ interact: 'E', use: 'R', drop: 'X', view: 'V', jump: 'Space', left: 'A', right: 'D', forward: 'W', back: 'S', subtitles: 'C' })[a as 'use'] ?? '?';
const eye = (e: Partial<Eye> = {}): Eye => ({ me: 0, picked: -1, cursor: -1, into: null, sure: false, partner: 1, thinking: false, advice: -1, left: [600, 552.2], other: 'Owl', wait: false, warm: false, held: null, gone: '', ...e });
describe('the card beside the board', () => {
  const card = (a: Arbiter, e: Partial<Eye> = {}): string => { const s = tellChess(a.match, lineOf(a.match), eye(e), key); return [s.head, ...s.lines, s.foot].join(' | '); };
  it('explains the piece in hand, and why it cannot move', () => {
    expect(tellPiece(newLine(), squareOf('b1'))).toEqual({ head: 'Knight', lines: ['Pick a dot', 'Jumps in an L.'] }); expect(tellPiece(newLine(), squareOf('a1'))!.lines).toEqual(['It cannot move now', 'It is blocked, or it guards your king.']); expect(tellPiece(newLine(), squareOf('e7'))).toBeNull(); expect(tellPiece(newLine(), squareOf('e4'))).toBeNull();
    expect(tellPiece(game('e2e4 f7f6 d1h5'), squareOf('a7'))!.lines[1]).toBe('It cannot save your king.'); expect(tellPiece(game('e2e4 d7d5'), squareOf('e4'))!.lines[0]).toBe('Pick a dot or a red ring'); expect(tellPiece(newLine(), squareOf('b1'), 'E')!.lines).toEqual(['E picks it up', 'Jumps in an L.']); expect(tellPiece(newLine(), squareOf('a1'), 'E')!.lines[0]).toBe('It cannot move now'); expect(tellPiece(newLine(fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')), squareOf('a7'))!.lines[0]).toBe('Pick a dot');
  });
  it('says whose move it is, what they played, the time, and a draw on offer', () => {
    const a = two(); expect(card(a)).toContain('Your turn | Pick a piece that glows'); expect(card(a, { me: 1, other: 'Fox' })).toContain('Fox is thinking | Wait for your turn'); plays(a, 'e2e4'); a.move(1, 'draw'); expect(card(a)).toContain('Owl is thinking | Wait for your turn | You 10:00, Owl 9:13. | Owl offers a draw. R takes it.'); expect(card(a, { sure: true })).toContain('the bets go back'); plays(a, 'e7e5'); expect(card(a, { sure: true })).toContain('Owl would win both bets');
  });
  it('says how it ended and what comes next', () => { const a = two(20); plays(a, FOOLS); expect(card(a)).toContain('Owl wins | Checkmate | 0 to 1 so far. | Next: 20 coins each'); expect(card(a, { me: 1, other: 'Fox' })).toContain('You win 40 coins | Checkmate'); a.move(1, 'ready'); expect(card(a)).toContain('Owl is ready | Press E to play for 20 coins'); });
  it('never speaks of a game for nothing, and tells one alone that bets wait for a guest', () => { const a = new Arbiter(); a.seat([true, false]); expect(card(a, { warm: true })).toContain('Your turn | Pick a piece that glows | Bets begin when a guest sits down.'); expect(card(a, { warm: true, advice: mv('e2e4') })).toContain('Move the blue piece to the blue square'); });
  it('counts the last ten seconds in tenths', () => { expect([timeOf(600), timeOf(61), timeOf(59.2), timeOf(9.94), timeOf(0)]).toEqual(['10:00', '1:01', '1:00', '0:09.9', '0:00.0']); });
  it('lights only the plates that do something now', () => {
    const lit = (a: Arbiter, e: Partial<Eye> = {}): (string | null)[] => chessPlates(a.match, eye(e), key).map((p) => (p?.lit ? p.says : null)), a = pair(); expect(lit(a)).toEqual(['Play', 'Bet 10', '10 min', 'Get up']); a.move(0, 'ready'); expect(lit(a)[0]).toBeNull(); a.move(1, 'ready');
    expect(lit(a, { picked: 12 })).toEqual(['Move here', 'Offer a draw', 'Resign', 'Get up']); expect(lit(a, { me: 1 })[0]).toBeNull(); expect(lit(a, { into: 'q' })).toEqual(['Put down', 'Other', null, 'Get up']);
  });
});

const seen = vi.hoisted(() => ({ made: null as unknown as { shown: { cursor: number; picked: number; can: number[]; free: number[]; advice: number; into: { kind: string } | null }; said: { head: string } | null; fell: number; folded: boolean; square: number; plate: number; plates: ({ says: string; keys: string[]; lit: boolean } | null)[] } }));
vi.mock('../src/play/chessview', async () => {
  const { Group, Vector3: V } = await import('three');
  return { NOTHING: { cursor: -1, picked: -1, can: [], free: [], advice: -1, into: null }, ChessView: class {
    group = new Group(); onPiece = null; shown = {} as never; said = null; fell = -1; folded = false; moving = false; square = -1; plate = -1;
    constructor() { seen.made = this; }
    world(x: number, z: number, y = 0): unknown { return new V(x, y, z); } at(): unknown { return new V(); } lever(): unknown { return new V(); }
    show(): void { this.fell = -1; } topple(i: number): void { this.fell = i; } mark(s: never): void { this.shown = s; } time(): void {} sits(): void {} bet(): void {} pot(): unknown { return new V(); } say(s: never, p: never): void { this.said = s; this.plates = p; } plates = []; write(): void {} update(): void {} tabbed(): boolean { return false; } fold(): void { this.folded = !this.folded; }
    under(): unknown { return { square: this.square, plate: this.plate }; }
  } };
});
const { Chessboard } = await import('../src/play/chessboard');
const seat = (x: number, z: number): Seat => ({ id: 1, x, y: 0.45, z, yaw: 0, tail: 1, width: 0.2, front: 0.2, arm: 0, occupant: null });
class Guest { x = 0; z = 0; floor = 0; seat: Seat | null = null; present = true; hands = null; character = { brow: 0.146 }; got = 0; interact(): void { this.got++; this.seat = null; } }

describe('at the board', () => {
  const chairs = [0, 1].map((i) => seat(chessChair(i).x, chessChair(i).z));
  function room(online = false, host = true) {
    const fox = new Guest(), owl = new Guest(), sent: number[][] = [], shows: Match[] = [], held = new Set<string>(), desk = new Arbiter();
    let v = 1;
    const plays = async ({ what, at, spot }: Play): Promise<{ coins: number; table: Seen }> => {
      if (what === 'join') desk.sit(at, 1000); else if (what === 'leave') desk.rise(at); else if (what !== 'look') desk.move(at, what as Ask, spot);
      return { coins: 1000, table: { v: ++v, rest: null, mine: what === 'leave' ? -1 : at, grown: true, may: 1000, state: desk.save() } };
    };
    const it = { me: fox };
    const board = new Chessboard({ mats: {}, bank: { signedIn: true, plays, counts() {}, lays() {} }, session: { online, askChess: (...a: number[]) => { sent.push(a); }, showChess: (m: Match) => { shows.push(m); } }, sounds: { noise() {} }, players: [fox, owl], me: () => it.me, seats: [...chairs, seat(9, 9)], nameOf: (i: number) => ['Fox', 'Owl'][i], key, held: (a: string) => held.has(a), wide: () => 16 / 9 } as never, () => host);
    const soon = (): Promise<void> => new Promise((d) => { setTimeout(d, 0); }), act = async (...a: Action[]): Promise<void> => { for (const x of a) { board.act(x); await soon(); } }, go = (s: number): void => { for (let t = 0; t < s; t += 0.1) board.update(0.1, host); };
    const click = async (says: string): Promise<void> => { seen.made.square = squareOf(says); board.point(new Ray(), true, false); board.press(false); await soon(); };
    const asks = async (i: number, what: Ask, spot = 0): Promise<void> => { desk.move(i, what, spot); board.asked(i, ASKS.indexOf('stir')); go(0.1); await soon(); };
    const sit = (): void => { fox.seat = chairs[0]; go(0.1); board.sit(); }, both = async (): Promise<void> => { owl.seat = chairs[1]; desk.sit(1, 1000); sit(); await soon(); };
    return { board, fox, owl, sent, shows, held, act, asks, go, click, sit, both, match: (): Match => desk.match };
  }
  beforeEach(() => { vi.stubGlobal('Worker', undefined); });

  it('is played by clicking a piece and then a square, one after the other', async () => {
    const r = room(); await r.both(); expect(r.board.playing).toBe(true); await r.act('interact'); await r.asks(1, 'ready'); expect(r.match().on).toBe(true); expect(seen.made.shown.free).toHaveLength(10); await r.click('e2'); expect(seen.made.shown.free).toEqual([]); expect(seen.made.shown.can.map(nameOf).sort()).toEqual(['e3', 'e4']); await r.click('e4'); expect(r.match().moves.map(said)).toEqual(['e2e4']); expect(seen.made.shown.free).toEqual([]); await r.click('d2'); expect(seen.made.shown.can).toEqual([]);
    await r.asks(1, 'move', mv('e7e5')); await r.click('d2'); await r.click('d2'); expect(seen.made.shown.picked).toBe(-1); await r.click('d2'); await r.click('g1'); expect(seen.made.shown.picked).toBe(squareOf('g1'));
  });
  it('is played by dragging too', async () => { const r = room(); await r.both(); await r.act('interact'); await r.asks(1, 'ready'); seen.made.square = squareOf('g1'); r.board.point(new Ray(), true, false); seen.made.square = squareOf('f3'); r.board.point(new Ray(), false, false); r.board.press(false); expect(r.match().moves.map(said)).toEqual(['g1f3']); });
  it('is played by keys, with the far side always ahead', async () => { const r = room(); await r.both(); await r.act('interact'); await r.asks(1, 'ready'); await r.act('forward', 'interact', 'forward', 'forward', 'interact'); expect(r.match().moves.map(said)).toEqual(['e2e4']); });
  it('lets a pawn choose what it becomes', async () => {
    const r = room(); await r.both(); await r.act('interact'); await r.asks(1, 'ready'); for (const m of ['h2h4', 'g7g5', 'h4g5', 'h7h6', 'g5h6', 'a7a6', 'h6h7', 'a6a5']) await r.asks(r.match().moves.length % 2, 'move', mv(m)); await r.click('h7'); await r.click('g8'); expect(seen.made.shown.into?.kind).toBe('q'); await r.act('right'); expect(seen.made.shown.into?.kind).toBe('r'); await r.act('interact'); expect(r.match().moves.map(said).pop()).toBe('h7g8r');
  });
  it('asks twice before giving up, and lays the king down', async () => {
    const r = room(); await r.both(); await r.act('interact'); await r.asks(1, 'ready'); await r.asks(0, 'move', mv('e2e4')); await r.asks(1, 'move', mv('e7e5')); await r.act('drop'); expect(r.match().on).toBe(true); r.go(5); await r.act('drop'); expect(r.match().on).toBe(true); await r.act('drop'); expect(r.match().ends).toEqual({ how: 'resign', won: 1 }); expect(seen.made.fell).toBe(0); r.board.hear(structuredClone(r.match())); expect(seen.made.fell).toBe(0);
  });
  it('does not let them get up in the middle by one touch', async () => { const r = room(); await r.both(); await r.act('interact'); await r.asks(1, 'ready'); await r.asks(0, 'move', mv('e2e4')); await r.asks(1, 'move', mv('e7e5')); await r.act('jump'); expect(r.fox.got).toBe(0); await r.act('jump'); expect(r.fox.got).toBe(1); r.go(0.2); expect(r.match().sides).toMatchObject([null, { wins: 1 }]); });
  it('asks the server, and tells the host only that the others should look', async () => { const r = room(true, false); r.owl.seat = chairs[1]; await r.both(); const a = new Arbiter(); a.seat([true, true]); r.board.hear(a.save()); r.go(0.1); await new Promise((d) => { setTimeout(d, 0); }); await r.act('interact'); expect(r.match().sides[0]!.ready).toBe(true); expect(new Set(r.sent.map(([what]) => what))).toEqual(new Set([ASKS.indexOf('stir')])); expect(r.shows).toEqual([]); });
  it('shows one alone a good move from the very first', async () => {
    vi.stubGlobal('Worker', class { onmessage: ((e: unknown) => void) | null = null; postMessage(q: { id: number }): void { queueMicrotask(() => this.onmessage?.({ data: { id: q.id, move: mv('e2e4') } })); } });
    const r = room(); r.sit(); r.go(0.2); await Promise.resolve(); await Promise.resolve(); await new Promise((d) => { setTimeout(d, 0); }); expect(seen.made.shown.advice).toBe(mv('e2e4')); r.act('view'); expect(seen.made.shown.advice).toBe(-1);
  });
  it('is seen from above first, and one key or plate brings the view down and back up without touching the game', async () => {
    const r = room(), from = new Vector3(), at = new Vector3(), high = (): number => { r.board.shot(from, at); return from.y; }; await r.both(); await r.act('interact'); await r.asks(1, 'ready'); await r.asks(0, 'move', mv('e2e4')); await r.asks(1, 'move', mv('e7e5'));
    expect(high()).toBeCloseTo(0.54); expect(seen.made.plates[4]).toEqual({ keys: ['C'], says: 'Change view', lit: true }); await r.click('d2'); await r.act('drop', 'subtitles'); expect(high()).toBeCloseTo(0.54); r.go(0.2); expect(high()).toBeLessThan(0.5); expect(high()).toBeGreaterThan(0.33); r.go(1); expect(high()).toBeCloseTo(0.32); expect(seen.made.shown.picked).toBe(squareOf('d2')); expect(seen.made.said!.head).toBe('Give up?');
    r.board.leave(); r.board.sit(); expect(high()).toBeCloseTo(0.32); seen.made.plate = 4; r.board.point(new Ray(), true, false); r.go(1); expect(high()).toBeCloseTo(0.54);
  });
  it('listens only to those who sit at it, and never lets two play without the server', async () => { const r = room(); r.sit(); r.board.asked(1, ASKS.indexOf('move'), mv('e2e4')); expect(r.shows.at(-1)!.moves).toEqual([]); r.owl.seat = chairs[1]; r.go(0.1); for (const i of [0, 1]) r.board.asked(i, ASKS.indexOf('ready')); expect(r.shows.at(-1)).toMatchObject({ on: false, sides: [{ ready: false }, { ready: false }] }); });
});

describe('the two chairs', () => {
  it('face each other across the board, and both have the door before them', () => {
    const [a, b] = [0, 1].map(chessChair), ahead = (c: typeof a, x: number, z: number): number => ((x - c.x) * Math.sin(c.yaw) + (z - c.z) * Math.cos(c.yaw)) / Math.hypot(x - c.x, z - c.z);
    expect(ahead(a, b.x, b.z)).toBeCloseTo(1); expect(ahead(b, a.x, a.z)).toBeCloseTo(1); for (const c of [a, b]) expect(ahead(c, 0.74, -4.5)).toBeGreaterThan(0.1); expect(new Vector3(0, 0, 1).applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), CHESS.yaw)).x).toBeCloseTo(Math.sin(a.yaw));
  });
});

describe('the two views of the board', () => {
  const screens = [16 / 9, 16 / 10, 4 / 3, 21 / 9], brows = [0.117, 0.146, 0.214];
  it('keep every key, the whole help card and the far king on the screen, for every guest and shape of window', () => {
    for (const low of [0, 0.5, 1]) for (const brow of brows) for (const wide of screens) { const look = lookFrom(low, brow), zoom = zoomFor(look, wide); for (const p of mustShow()) { const { x, y } = onScreen(look, p, wide, zoom); expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.98); } }
  });
  it('place things on the screen where the camera does', () => {
    for (const low of [0, 1]) { const look = lookFrom(low), c = new PerspectiveCamera(52, 1.6, 0.05, 50); c.zoom = 1.04; c.updateProjectionMatrix(); c.position.set(0, look.y, look.z); c.lookAt(0, 0, look.at); c.updateMatrixWorld(); for (const p of mustShow()) { const v = new Vector3(...p).project(c), at = onScreen(look, p, 1.6, 1.04); expect(at.x).toBeCloseTo(v.x); expect(at.y).toBeCloseTo(v.y); } }
  });
  it('leave the board, the keys, the help card, the score sheet and the booklet each a place of their own on the table, with the card behind the rest', () => {
    const rim = CHESS.square * 4 + 0.034, half = CARD.w / 2 + 0.004, sheet = { x: -CHESS.pad, w: 0.109, d: 0.15 }, book = { x: -CHESS.book, w: 0.165, d: 0.12 };
    expect(ROW - DEEP / 2).toBeGreaterThan(rim); expect(CARD.x - half).toBeGreaterThan(rim); expect(CARD.x + half).toBeLessThan(CHESS.w / 2); expect(CARD.z - CARD.h * Math.sin(CARD.lean)).toBeGreaterThan(-CHESS.d / 2 + 0.1);
    for (const lies of [sheet, book]) expect(CARD.z + 0.006).toBeLessThan(-lies.d / 2 - 0.01); expect(sheet.x + sheet.w / 2).toBeLessThan(book.x - book.w / 2); expect(sheet.x - 0.066).toBeGreaterThan(rim); expect(book.x + book.w / 2).toBeLessThan(CHESS.w / 2);
  });
});

describe('the square you point at', () => {
  const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (k === 'wood' ? () => plain : plain) }) as never;
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }); });
  afterAll(() => vi.unstubAllGlobals());
  const make = (moves = ''): ChessView => { const v = new ChessView(mats); v.show(game(moves), 0); return v; };
  const ringOn = (v: ChessView, square: string): number => {
    const rings = v.group.children.find((m): m is InstancedMesh => m instanceof InstancedMesh && m.geometry instanceof RingGeometry)!, m = new Matrix4(), size = new Vector3();
    rings.getMatrixAt(squareOf(square), m); return size.setFromMatrixScale(m).x;
  };
  it('has a gold frame with a dark edge on both sides of it, so it shows on pale and dark squares alike', () => {
    const [edge, gold] = make().cursor.children as Mesh<RingGeometry, MeshBasicMaterial>[], bright = (m: typeof gold): number => m.material.color.getHSL({ h: 0, s: 0, l: 0 }).l, { innerRadius: a, outerRadius: b } = edge.geometry.parameters, { innerRadius: c, outerRadius: d } = gold.geometry.parameters;
    expect(a).toBeLessThan(c); expect(d).toBeLessThan(b); expect(gold.renderOrder).toBeGreaterThan(edge.renderOrder); expect(bright(gold)).toBeGreaterThan(bright(edge) + 0.3); expect(b * Math.SQRT2).toBeLessThan(CHESS.square * 1.1);
  });
  it('is framed wherever you point, and nothing is framed when you point at nothing or wait for the other', () => {
    const v = make(); v.update(0.02); expect(v.cursor.visible).toBe(false);
    for (const s of ['h3', 'g5']) { v.mark({ ...NOTHING, cursor: squareOf(s) }); v.update(0.02); const { x, z } = placeOf(squareOf(s), 0); expect(v.cursor.visible).toBe(true); expect(v.cursor.position.x).toBeCloseTo(x); expect(v.cursor.position.z).toBeCloseTo(z); expect(ringOn(v, s)).toBe(0); }
    v.mark(NOTHING); v.update(0.02); expect(v.cursor.visible).toBe(false);
  });
  it('keeps the red ring of a piece you can take whole inside the frame', () => {
    const v = make('e2e4 d7d5'), can = [squareOf('d5'), squareOf('e5')], inside = (v.cursor.children[0] as Mesh<RingGeometry>).geometry.parameters.innerRadius * Math.SQRT1_2;
    v.mark({ ...NOTHING, picked: squareOf('e4'), can }); v.update(0.02); expect(ringOn(v, 'd5')).toBe(1); expect(ringOn(v, 'e5')).toBe(0);
    v.mark({ ...NOTHING, picked: squareOf('e4'), can, cursor: squareOf('d5') }); v.update(0.02); expect(ringOn(v, 'd5')).toBeGreaterThan(0.5); expect(ringOn(v, 'd5') * CHESS.square * 0.47).toBeLessThan(inside);
  });
});
