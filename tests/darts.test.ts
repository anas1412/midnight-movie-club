import { describe, expect, it, vi } from 'vitest';
import { ORDERS, advise, bedAt, dartAt, emptyMatch, FAR, finish, FINE, IDLE, FETCHED, isDart, isMatch, longOf, Marker, mayOrder, middleOf, mustFetch, shortOf, spotOf, visit, worth, type Bed, type Match } from '../src/play/legs';
// @ts-expect-error
import { PLAYS } from '../server/plays.js';
import { isMessage } from '../src/net/protocol';
import { CALM, sagging, swayAt, tellDarts, unsteady } from '../src/play/darts';
import type { Trouble } from '../src/play/cointable';
import { RINGS, SECTORS } from '../src/play/board';

vi.mock('../src/play/pays', async (real) => ({ ...await real<typeof import('../src/play/pays')>(), STAKES: [10, 20, 50] }));

const bed = (says: string): Bed => (says === 'Bull' ? { n: 25, times: 2 } : says === '25' ? { n: 25, times: 1 } : says === '0' ? { n: 0, times: 0 } : /^[DT]/.test(says) ? { n: Number(says.slice(1)), times: says[0] === 'D' ? 2 : 3 } : { n: Number(says), times: 1 });
const spot = (says: string): [number, number] => { if (says === '0') return [2000, 0]; const { x, y } = middleOf(bed(says)); return [Math.round(x * FINE), Math.round(y * FINE)]; };
const throws = (k: Marker, who: number, ...beds: string[]): void => { for (const b of beds) expect(k.order(who, 'throw', ...spot(b)), b).toBe(true); };
const alone = (from: 301 | 501 = 501, left?: number): Marker => { const k = new Marker(); k.order(4, 'join'); if (from === 301) k.order(4, 'swap'); if (left !== undefined) { k.match.sides[0]!.left = left; k.match.start = left; k.match.thrown = 9; } return k; };
const paid = (k: Marker): Marker => { for (const s of k.match.sides) if (s) s.chips = 100; return k; };
const pair = (k = alone()): Marker => { k.order(7, 'join'); return paid(k); };
const two = (): Marker => { const k = pair(); k.order(4, 'ready'); k.order(7, 'ready'); return k; };

describe('the board', () => {
  it('counts what a dart lands in, by the real rings and the real order of the numbers', () => {
    expect([bedAt(0, 0), bedAt(0, 0.0064), bedAt(0, 0.0159), bedAt(0, 0.0161), bedAt(0, 0.098), bedAt(0, 0.1), bedAt(0, 0.108), bedAt(0, 0.163), bedAt(0, 0.171)].map(shortOf)).toEqual(['Bull', '25', '25', '20', '20', 'T20', '20', 'D20', '0']);
    expect([bedAt(0.13, 0), bedAt(-0.13, 0), bedAt(0, -0.13), bedAt(0.04, 0.12), bedAt(-0.04, 0.12)].map((b) => b.n)).toEqual([6, 11, 3, 1, 5]);
  });
  it('has a middle for every bed that lies in that bed', () => { for (const n of [...SECTORS, 25]) for (const times of [1, 2, 3] as const) if (n !== 25 || times < 3) { const m = middleOf({ n, times }); expect(bedAt(m.x, m.y)).toEqual({ n, times }); } expect(Math.hypot(...Object.values(middleOf(bed('T7'))) as [number, number])).toBeCloseTo((RINGS.treble[0] + RINGS.treble[1]) / 2); });
  it('is spoken of in words', () => { expect(['Bull', '25', 'T20', 'D7', '3', '0'].map((s) => longOf(bed(s)))).toEqual(['the bull', 'the ring round the bull', 'treble 20', 'double 7', '3', 'nothing']); });
});

describe('the way out', () => {
  it('adds up, ends with any dart, and is known for everything that can be finished', () => {
    const never = [179, 178, 176, 175, 173, 172, 169, 166, 163];
    for (let left = 1; left <= 180; left++) {
      const way = finish(left, 3);
      if (never.includes(left)) { expect(way, `${left}`).toBeNull(); continue; }
      expect(way!.reduce((s, b) => s + worth(b), 0)).toBe(left); expect(way!.length).toBeLessThanOrEqual(3);
    }
    expect([finish(0, 3), finish(181, 3), finish(23, 1), finish(100, 1), finish(40, 0)]).toEqual([null, null, null, null, null]);
  });
  it('is the one people take', () => { const way = (n: number, d = 3): string => finish(n, d)!.map(shortOf).join(' '); expect([way(180), way(40), way(32), way(50, 1), way(20), way(1), way(60)]).toEqual(['T20 T20 T20', 'D20', 'D16', 'Bull', '20', '1', 'T20']); });
  it('is treble twenty until then, and otherwise leaves one dart for the next visit', () => {
    expect(advise(501, 3)).toEqual({ at: bed('T20'), way: null }); expect(advise(40, 1).at).toEqual(bed('D20')); expect(advise(5, 1)).toEqual({ at: bed('5'), way: [bed('5')] }); expect(advise(23, 1).way).toBeNull(); expect(worth(advise(23, 1).at)).toBeLessThan(23); expect(advise(170, 2).way).toBeNull();
  });
});

describe('a leg of darts', () => {
  it('counts down three darts at a time, and waits for them to be fetched', () => {
    const k = alone(); throws(k, 4, 'T20', '5'); expect(visit(k.match)).toBe(65); expect(k.order(4, 'fetch')).toBe(false); throws(k, 4, '0'); expect(k.match.sides[0]).toMatchObject({ who: 4, left: 436, legs: 0, last: 65 }); expect(mustFetch(k.match)).toBe(true); expect(k.order(4, 'throw', 0, 0)).toBe(false);
    expect(k.match.best).toEqual({ who: 4, score: 65 }); expect(k.order(4, 'fetch')).toBe(true); expect([k.match.darts, k.match.start, k.match.serial, k.match.turn]).toEqual([[], 436, 3, 0]); throws(k, 4, '1', '1', '1'); expect(k.match.best!.score).toBe(65);
  });
  it('is won by any dart that reaches nothing, and counts for nothing when it goes too far', () => {
    for (const [left, beds, ends, after] of [[40, ['D20'], 'won', 0], [50, ['Bull'], 'won', 0], [20, ['20'], 'won', 0], [60, ['T20'], 'won', 0], [21, ['20'], null, 1], [1, ['1'], 'won', 0], [1, ['2'], 'bust', 1], [10, ['5', '6'], 'bust', 10], [32, ['16', 'D8'], 'won', 0], [22, ['20'], null, 2]] as const) {
      const k = alone(501, left); throws(k, 4, ...beds); expect([k.match.ends, k.match.sides[0]!.left], `${left}`).toEqual([ends, after]); expect(k.match.sides[0]!.legs).toBe(ends === 'won' ? 1 : 0);
    }
    const k = alone(501, 40); throws(k, 4, 'D20'); k.order(4, 'fetch'); expect(k.match).toMatchObject({ ends: null, thrown: 0, start: 501, sides: [{ left: 501, legs: 1 }, null] });
  });
  it('is 501 or 301, chosen before the first dart', () => { const k = alone(301); expect(k.match.sides[0]!.left).toBe(301); throws(k, 4, '1'); expect(k.order(4, 'swap')).toBe(false); });
  it('goes from one to the other, and whoever did not start starts the next', () => {
    const k = two(); expect(k.match.sides.map((s) => s!.who)).toEqual([4, 7]); expect(k.order(7, 'throw', 0, 0)).toBe(false); throws(k, 4, '1', '1', '1'); expect(k.order(7, 'fetch')).toBe(false); k.order(4, 'fetch'); expect(k.match.turn).toBe(1); throws(k, 7, 'T20', 'T20', 'T20'); k.order(7, 'fetch');
    expect([k.match.turn, k.match.start]).toEqual([0, 498]); k.match.sides[0]!.left = k.match.start = 2; throws(k, 4, 'D1'); k.order(4, 'fetch'); expect(k.match.turn).toBe(1); expect(k.match.sides.map((s) => [s!.left, s!.legs])).toEqual([[501, 1], [501, 0]]);
  });
  it('starts afresh when a second one steps up, has no room for a third, and goes on when one leaves', () => {
    const k = alone(); throws(k, 4, 'T20'); pair(k); expect(k.match).toMatchObject({ thrown: 0, darts: [], turn: 0, sides: [{ left: 501 }, { left: 501 }] }); expect(k.order(9, 'join')).toBe(false); expect(k.order(4, 'join')).toBe(false); k.order(4, 'ready'); k.order(7, 'ready');
    throws(k, 4, '20'); k.order(4, 'leave'); expect(k.match).toMatchObject({ turn: 1, darts: [], start: 501 }); throws(k, 7, '20', '20', '20'); k.order(7, 'fetch'); expect(k.match.turn).toBe(1); expect(k.keep(() => false)).toBe(true); expect(k.match).toMatchObject({ sides: [null, null], darts: [], best: { score: 60 } }); expect(k.keep(() => false)).toBe(false);
  });
  it('keeps the warm-up of whoever is in the middle of it until they say yes to a newcomer', () => {
    const k = alone(); throws(k, 4, 'T20'); expect(k.arrives(7)).toBe(true); expect(k.match).toMatchObject({ thrown: 1, knock: { who: 7, no: false }, sides: [{ left: 441 }, null] }); expect([k.arrives(7), k.arrives(9), k.order(7, 'let'), k.order(9, 'leave')]).toEqual([false, false, false, false]); throws(k, 4, '1'); expect(isMatch(JSON.parse(JSON.stringify(k.match)))).toBe(true); expect(isMatch({ ...k.match, knock: { who: 64, no: false } })).toBe(false);
    expect(k.order(4, 'let')).toBe(true); expect(k.match).toMatchObject({ thrown: 0, darts: [], sides: [{ who: 4, left: 501 }, { who: 7, left: 501 }] }); expect(k.match.knock).toBeUndefined();
  });
  it('takes a newcomer at once before the first dart', () => { const k = alone(); expect(k.arrives(7)).toBe(true); expect(k.match.sides.map((s) => s!.who)).toEqual([4, 7]); });
  it('hears a no until the leg is over, then asks again, and forgets a newcomer who goes away', () => {
    const k = alone(501, 40); k.arrives(7); expect(k.order(4, 'refuse')).toBe(true); expect(k.match.knock).toEqual({ who: 7, no: true }); expect(k.order(4, 'let')).toBe(false); throws(k, 4, 'D20'); expect(k.match.knock!.no).toBe(true); k.order(4, 'fetch'); expect(k.match.knock!.no).toBe(false); expect(k.match.sides[1]).toBeNull();
    expect(k.order(7, 'leave')).toBe(true); expect(k.match.knock).toBeUndefined(); throws(k, 4, '1'); k.arrives(7); expect(k.keep((who) => who !== 7)).toBe(true); expect(k.match).toMatchObject({ thrown: 1, sides: [{ who: 4 }, null] }); expect(k.match.knock).toBeUndefined();
  });
  it('does not wait for ever in company, and does alone', () => {
    const k = two(); expect(k.tick(IDLE - 1)).toBe(false); expect(k.tick(2)).toBe(true); expect(k.match.turn).toBe(1); throws(k, 7, '1', '1', '1'); expect(k.tick(FETCHED - 1)).toBe(false); expect(k.tick(2)).toBe(true); expect(k.match).toMatchObject({ turn: 0, darts: [] });
    k.order(4, 'leave'); expect(k.tick(1000)).toBe(false);
  });
  it('is played by two only for a stake both agreed to, and the winner takes both', () => {
    const k = alone(); k.order(7, 'join'); expect(k.order(4, 'ready')).toBe(false); paid(k); expect(k.order(4, 'throw', 0, 0)).toBe(false); expect(k.order(4, 'less')).toBe(false); expect(k.order(4, 'ready')).toBe(true); expect(k.order(4, 'ready')).toBe(false); expect(k.order(7, 'more')).toBe(true); expect(k.match.sides[0]!.ready).toBe(false); expect(k.order(4, 'swap')).toBe(true);
    k.match.sides[1]!.chips = 10; k.order(4, 'ready'); expect(k.order(7, 'ready')).toBe(false); k.order(7, 'less'); k.order(4, 'ready'); k.order(7, 'ready'); expect(k.match).toMatchObject({ from: 301, stake: 10, bet: { leg: 1, staked: 10, winner: null } }); for (const what of ['more', 'swap', 'ready'] as const) expect(k.order(4, what)).toBe(false);
    k.match.sides[0]!.left = k.match.start = 2; throws(k, 4, 'D1'); expect(k.match.bet!.winner).toBe(0); expect(k.match.sides.map((s) => s!.chips)).toEqual([100, 10]); expect(k.order(7, 'ready')).toBe(false); k.order(4, 'fetch'); expect(k.order(7, 'throw', 0, 0)).toBe(false); k.order(7, 'ready'); k.order(4, 'ready'); expect(k.match.bet).toEqual({ leg: 2, staked: 10, winner: null }); throws(k, 7, '20');
  });
  it('is called off for both when both drop out, and only while it runs', () => {
    const k = two(); expect(k.callOff()).toBe(true); expect(k.match.bet!.winner).toBe(-1); expect(isMatch(structuredClone(k.match))).toBe(true); expect(k.callOff()).toBe(false);
    expect(alone().callOff()).toBe(false); expect(isMatch({ ...k.match, bet: { ...k.match.bet!, winner: -2 } })).toBe(false);
  });
  it('is lost by whoever leaves in the middle, and by nobody between legs', () => {
    const k = two(); k.order(4, 'leave'); expect(k.match).toMatchObject({ bet: { winner: 1 }, sides: [null, { who: 7 }] }); k.order(9, 'join'); expect(k.match.bet).toBeNull(); k.order(9, 'leave'); expect(k.match).toMatchObject({ bet: null, sides: [null, { who: 7 }] });
  });
  it('tells the others to look again, which starts afresh with an empty line', () => { const k = new Marker(); k.order(4, 'join'); k.order(4, 'stir'); expect(k.match.look).toBe(1); expect(k.order(9, 'stir')).toBe(false); k.order(4, 'leave'); expect(k.match.look).toBe(0); });
  it('sends where a dart lands in one number', () => { for (const d of [{ x: 0, y: 0 }, { x: -2900, y: 3300 }, { x: 2900, y: -3300 }, { x: 2900, y: 3300 }, { x: 17, y: -1030 }]) expect(dartAt(spotOf(d))).toEqual(d); expect(spotOf({ x: 2900, y: 3300 })).toBe(PLAYS.darts.spots); });
  it('goes on with another host where it was', () => { const a = two(); throws(a, 4, 'T20'); const b = new Marker(); b.adopt(a.match); throws(b, 4, 'T19'); expect(b.match.sides[0]!.left).toBe(501 - 117); expect(a.match.darts).toHaveLength(1); });
  it('is believed only when it can be', () => {
    const k = two(); throws(k, 4, 'T20', '0'); const good = (): Match => structuredClone(k.match); expect(isMatch(JSON.parse(JSON.stringify(good())))).toBe(true); expect(isMatch(emptyMatch())).toBe(true);
    for (const bad of [null, {}, { ...good(), from: 401 }, { ...good(), turn: 2 }, { ...good(), sides: [null, good().sides[1]] }, { ...good(), sides: [null] }, { ...good(), darts: [{ x: 1e6, y: 0 }] }, { ...good(), darts: Array(4).fill({ x: 0, y: 0 }) }, { ...good(), ends: 'tie' }, { ...good(), best: { who: 1, score: 181 } }, { ...good(), start: -1 }]) expect(isMatch(bad)).toBe(false);
    expect([isDart({ x: 0.5, y: 0 }), isDart({ x: FAR.x * FINE, y: 0 }), isDart({ x: 0, y: FAR.y * FINE + 1 })]).toEqual([false, true, false]);
  });
});

describe('what is sent about the darts', () => {
  it('is listened to only when it makes sense', () => {
    for (const [what, x, y] of [[0, 0, 0], [ORDERS.length - 1, -2900, 3300], [1, 30, -1030]]) expect(isMessage({ t: 'dart', what, x, y })).toBe(true);
    for (const [what, x, y] of [[-1, 0, 0], [ORDERS.length, 0, 0], [1.5, 0, 0], [1, 2901, 0], [1, 0, -3301], [1, 0.5, 0], [1, null, 0]]) expect(isMessage({ t: 'dart', what, x, y })).toBe(false);
    expect(isMessage({ t: 'darts', match: emptyMatch() })).toBe(true); expect(isMessage({ t: 'darts', match: { ...emptyMatch(), from: 7 } })).toBe(false);
  });
});

describe('the arm', () => {
  it('steadies when held, tires when held too long, and never sways further than that', () => {
    expect(unsteady(1.2)).toBeLessThan(unsteady(-1) / 2); expect(unsteady(6)).toBeGreaterThan(unsteady(-1)); let most = 0; for (let t = 0; t < 60; t += 0.05) { const s = swayAt(t, 0.01); most = Math.max(most, Math.abs(s.x), Math.abs(s.y)); } expect(most).toBeLessThanOrEqual(0.01); expect(most).toBeGreaterThan(0.008); expect(CALM.near).toBeGreaterThan(CALM.far);
  });
  it('is never still enough to do the aiming: at its calmest it swings far past a treble, and it is back in the same place soon', () => {
    const bed = RINGS.treble[1] - RINGS.treble[0]; let inside = 0, visits = 0, was = false;
    for (let t = 0; t < 600; t += 0.01) { const { x, y } = swayAt(t, unsteady(1)), on = Math.hypot(x, y) < bed; if (on) inside++; if (on && !was) visits++; was = on; }
    expect(inside / 60_000).toBeLessThan(0.15); expect(visits).toBeGreaterThan(100);
  });
  it('drops the dart of whoever lets go too soon', () => { expect(sagging(0.1)).toBeGreaterThan(0.05); expect(sagging(0.8)).toBe(0); expect(sagging(-1)).toBe(0); });
});

describe('the slate', () => {
  const says = (k: Marker, who = 4, hint = true): ReturnType<typeof tellDarts> => tellDarts(k.match, who, hint, (i) => ({ 4: 'Fox', 7: 'Owl' })[i] ?? 'Cat', (a) => ({ interact: 'E', use: 'R', drop: 'X', view: 'V', jump: 'Space', forward: 'W', left: 'A', back: 'S', right: 'D' })[a as string]!);
  it('invites whoever passes while nobody plays, and shows them the game when somebody does', () => { expect(says(new Marker())).toMatchObject({ head: 'Darts', visit: 'Stand at the brass line', sides: [] }); expect(says(alone(), 9).keys).toHaveLength(1); expect(says(two(), 9).keys).toEqual([]); expect(says(two(), 9).sides.map((s) => s.name)).toEqual(['Fox', 'Owl']); });
  it('says what to aim for and how to finish, unless they would rather not know', () => {
    expect(says(alone()).advice).toBe('Hit the blue spot'); expect(says(alone(501, 40)).advice).toBe('Hit the blue and you win!'); expect(says(two(), 7).advice).toBe(''); expect(says(alone(), 4, false).advice).toBe(''); expect(says(alone(), 4, false).keys.map((k) => k.says)).toContain('Show the help');
    const k = alone(501, 100); throws(k, 4, 'T20'); expect(says(k).visit).toBe('60'); expect(says(k).advice).toBe('Hit the blue and you win!'); expect(says(k).sides[0]).toMatchObject({ name: 'You', left: '40', on: true });
  });
  it('puts the question to the one who throws, and tells the newcomer what was answered', () => {
    const k = alone(501, 100); k.arrives(7); expect(says(k)).toMatchObject({ news: 'Owl wants to play you', advice: 'Playing them ends this game' }); expect(says(k).keys.slice(0, 2)).toMatchObject([{ keys: 'R', says: 'Play Owl', lit: true }, { keys: 'X', lit: true }]); expect(says(k, 7)).toMatchObject({ news: 'Fox was asked to play you', advice: 'Wait for the answer' }); expect(says(k, 9).keys).toEqual([]);
    k.order(4, 'refuse'); expect(says(k).news).not.toContain('wants'); expect(says(k, 7)).toMatchObject({ about: 'Not just now', news: 'Fox plays on alone' });
  });
  it('explains a bust, and says who won', () => {
    for (const [left, beds, why] of [[19, ['20'], 'Too many points'], [10, ['5', '6'], 'Too many points']] as const) { const k = alone(501, left); throws(k, 4, ...beds); expect(says(k).news).toContain(why); expect(says(k).news).toContain(`Back to ${left}`); }
    const k = two(); k.match.sides[0]!.left = k.match.start = 2; throws(k, 4, 'D1'); expect(says(k).news).toBe('You win, and 20 coins'); expect(says(k, 7).news).toBe('Fox wins and 20 coins');
  });
  it('says what the two play for before they begin, and who is ready', () => {
    const k = pair(); k.order(4, 'more'); expect(says(k)).toMatchObject({ visit: '20 coins each', news: 'The winner takes 40 coins', advice: '' }); expect(says(k).keys[0]).toMatchObject({ says: 'Put in 20', lit: true }); k.order(4, 'ready'); expect(says(k).news).toBe('You are in. Owl still thinks'); expect(says(k, 7).news).toBe('Fox is in. Are you?'); expect(says(k).keys[0].lit).toBe(false); k.order(7, 'ready'); expect(says(k).about).toBe('40 coins for the winner');
    const told = (trouble: Trouble, who = 4): ReturnType<typeof tellDarts> => { const m = pair(); return tellDarts(m.match, who, true, () => 'Owl', (a) => a, { held: 60, trouble }); }; expect(told('pair')).toMatchObject({ visit: 'Enough between you two', foot: 'You have 60 coins' }); expect(told('pair').keys[0].lit).toBe(false); expect(told('age', 9).keys[0].says).toBe('Yes, I am 18 or older'); expect(told('sign', 9).about).toBe('Sign in to play');
  });
  it('names the keys that work now', () => {
    const k = two(), lit = (who: number): string[] => says(k, who).keys.filter((x) => x.lit).map((x) => x.keys); expect(lit(4)).toEqual(['E', 'Mouse', 'V', 'R']); expect(lit(7)).toEqual(['V', 'R']); expect(says(k, 7).news).toBe('Fox throws'); throws(k, 4, 'T20', 'T20', 'T20'); expect(says(k).news).toBe('One hundred and eighty!'); expect(says(k).keys[0].says).toBe('Get your darts back'); expect(says(k).foot).toBe('Best three darts tonight: 180, you'); expect(mayOrder(k.match, 4, 'fetch')).toBe(true);
  });
});
