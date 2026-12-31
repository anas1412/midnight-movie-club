import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMessage } from '../src/net/protocol';
import { ALL, anyStops, backOf, Bandit, emptySlots, isSlots, KEEPS, MACHINES, mayPull, PLACES, PRIZES, prizeOf, PULLS, STAKES, STRIPS, WAYS, type Stops } from '../src/play/reels';

afterEach(() => { vi.restoreAllMocks(); });
const at = (...row: string[]): Stops => row.map((f, i) => STRIPS[i].indexOf(f as never)) as Stops;

describe('the reels', () => {
  it('have twenty stops each, one moon each, and never the same twice in a row', () => { for (const s of STRIPS) { expect(s).toHaveLength(PLACES); expect(s.filter((f) => f === 'moon')).toHaveLength(1); s.forEach((f, i) => expect(f).not.toBe(s[(i + 1) % PLACES])); } });
  it('give what the card on the machine says', () => {
    expect([at('moon', 'moon', 'moon'), at('bar', 'bar', 'bar'), at('bell', 'bell', 'bell'), at('plum', 'plum', 'plum'), at('orange', 'orange', 'orange')].map((s) => backOf(s, 10))).toEqual([1000, 400, 200, 140, 100]);
    expect([at('cherry', 'cherry', 'cherry'), at('cherry', 'cherry', 'bar'), at('cherry', 'bar', 'cherry'), at('cherry', 'moon', 'moon')].map((s) => backOf(s, 50))).toEqual([250, 250, 100, 100]);
    expect([at('bar', 'cherry', 'cherry'), at('lemon', 'lemon', 'lemon'), at('moon', 'moon', 'bar')].map((s) => [prizeOf(s), backOf(s, 50)])).toEqual([[-1, 0], [-1, 0], [-1, 0]]);
  });
  it('keep exactly 4 in every 100, with every stop as likely as the next', () => {
    let back = 0; const ways = PRIZES.map(() => 0);
    for (let n = 0; n < 8000; n++) { const s: Stops = [Math.floor(n / 400), Math.floor(n / 20) % 20, n % 20], p = prizeOf(s); back += backOf(s, 10); if (p >= 0) ways[p]++; }
    expect(ALL).toBe(8000); expect(back).toBe(76_800); expect(KEEPS).toBeCloseTo(0.04, 10); expect(WAYS).toEqual(ways); expect(ways).toEqual([1, 8, 48, 80, 150, 160, 1440]);
  });
  it('are drawn evenly: a number that would favour the first stops is drawn again', () => {
    const given = [2 ** 32 - 1, 19, 20, 41]; vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => { (a as unknown as Uint32Array)[0] = given.shift()!; return a; }); expect(anyStops()).toEqual([19, 0, 1]); expect(given).toEqual([]);
  });
});

describe('the machine', () => {
  const lent = (...draws: Stops[]): Bandit => { const b = new Bandit(() => draws.shift()!); b.ask(3, 'join'); b.state.sides[0]!.chips = 1000; return b; };
  it('takes the bet, turns, and gives', () => { const b = lent([0, 0, 0], at('lemon', 'bar', 'bar')); expect(b.ask(3, 'spin', 4)).toBe(true); expect(b.state).toMatchObject({ pull: 1, stops: [0, 0, 0], sides: [{ who: 3, bet: 50, back: 5000, chips: 5950 }] }); b.ask(3, 'spin', 0); expect(b.state.sides[0]).toMatchObject({ bet: 1, back: 0, chips: 5949 }); });
  it('is for one, and only they can pull', () => { const b = lent([0, 0, 0]); expect([b.ask(4, 'join'), b.ask(4, 'spin'), b.ask(4, 'leave'), b.ask(4, 'stir')]).toEqual([false, false, false, false]); b.ask(3, 'leave'); expect(b.ask(4, 'join')).toBe(true); });
  it('counts how often the others should look again', () => { const b = lent(); expect(b.ask(3, 'stir')).toBe(true); expect(b.state).toMatchObject({ look: 1, pull: 0 }); });
  it('gives the next one no bet of somebody else', () => { const b = lent([0, 0, 0]); b.ask(3, 'spin'); b.ask(3, 'leave'); expect(b.state).toMatchObject({ pull: 1, sides: [null] }); b.ask(5, 'join'); expect(b.state.sides[0]).toMatchObject({ who: 5, bet: null, back: 0 }); });
  it('lends nothing to whoever runs out', () => { const b = new Bandit(() => [1, 1, 1]); b.ask(1, 'join'); b.state.sides[0]!.chips = 1; expect(b.ask(1, 'spin', 1)).toBe(false); b.ask(1, 'spin'); expect(b.state.sides[0]!.chips).toBe(0); expect(b.ask(1, 'spin')).toBe(false); });
  it('lets go of whoever walks away', () => { const b = lent(); expect(b.keep(() => true)).toBe(false); expect(b.keep(() => false)).toBe(true); expect(b.state.sides).toEqual([null]); expect(b.keep(() => false)).toBe(false); });
  it('goes on where it was', () => { const b = lent([4, 5, 6]); b.ask(3, 'spin'); const c = new Bandit(() => [0, 0, 0]).load(b.save()); expect(c.state).toEqual(b.state); expect(c.state).not.toBe(b.state); expect([c.rest, c.tick()]).toEqual([null, false]); });
  it('takes no bet that is not on the plate', () => { const b = lent([0, 0, 0]); for (const spot of [-1, STAKES.length, 0.5]) expect(mayPull(b.state, 3, 'spin', spot)).toBe(false); });
});

it('believes nothing odd from the others', () => {
  const m = emptySlots(), side = { who: 1, chips: 5, ready: false, bet: 10, back: 0 }; expect(isSlots(m)).toBe(true); expect(isMessage({ t: 'slots', nth: 1, slots: { ...m, sides: [side] } })).toBe(true);
  for (const odd of [null, {}, { ...m, stops: [0, 0] }, { ...m, stops: [0, 0, 20] }, { ...m, sides: [] }, { ...m, sides: [{ ...side, bet: 11 }] }, { ...m, sides: [{ ...side, chips: -1 }] }, { ...m, look: -1 }, { ...m, pull: 1.5 }]) expect(isMessage({ t: 'slots', nth: 1, slots: odd })).toBe(false);
  for (const nth of [undefined, -1, 0.5, MACHINES]) { expect(isMessage({ t: 'pull', nth, what: 1, spot: 0 })).toBe(false); expect(isMessage({ t: 'slots', nth, slots: m })).toBe(false); }
  expect(isMessage({ t: 'pull', nth: 0, what: 1, spot: STAKES.length - 1 })).toBe(true); for (const [what, spot] of [[PULLS.length, 0], [-1, 0], [1, STAKES.length], [1, 0.5]]) expect(isMessage({ t: 'pull', nth: 0, what, spot })).toBe(false);
});
