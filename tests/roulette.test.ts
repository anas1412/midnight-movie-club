import { Box3, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isMessage } from '../src/net/protocol';
import { colourOf, tellBet, wheelPlates } from '../src/play/roulette';
import { anyNumber, ASKS, backOn, BETTING, Croupier, emptyWheel, isWheel, mayAsk, MOST, nearestSpot, paysOn, PLAYERS, pocketOf, ROLL, sideOf, SPOTS, staked, stepSpot, TOP, type Wheel } from '../src/play/wheel';
import type { Dial } from '../src/play/clock';
import { BALL, BOWL, CRUISE, handed, pocketAt, seedOf, SETTLES, TAKES, thrown } from '../src/play/spin';
import { chipAt, LINGERS, payout, WheelView } from '../src/play/wheelview';
import { changeFor, KINDS, ownOf } from '../src/world/props/chips';
import type { Materials } from '../src/render/materials/library';
import { cellOf, CLOTH, isRed, ORDER, spinCell, SPINS, WHEEL } from '../src/world/props/wheel-table';

vi.mock('../src/play/pays', async (real) => ({ ...await real<typeof import('../src/play/pays')>(), STAKES: [10, 20, 50] }));

const on = (...covers: number[]): number => SPOTS.findIndex((s) => s.covers.length === covers.length && s.covers.every((n) => covers.includes(n)));
const key = (a: string): string => ({ interact: 'E', use: 'R', drop: 'X', left: 'A', right: 'D', back: 'S', forward: 'W', jump: 'Space', view: 'V' })[a] ?? '?';
const table = (number: number | (() => number), ...who: number[]): Croupier => { const c = new Croupier(typeof number === 'number' ? () => number : number); for (const w of who) c.ask(w, 'join'); for (const s of c.wheel.sides) if (s) s.chips = 100; return c; };

describe('the cloth', () => {
  it('has every bet a single zero wheel offers, once', () => {
    const of = (n: number): number => SPOTS.filter((s) => s.covers.length === n).length;
    expect([1, 2, 3, 4, 6, 12, 18].map(of)).toEqual([37, 60, 14, 23, 11, 6, 6]); expect(SPOTS).toHaveLength(157);
    expect(new Set(SPOTS.map((s) => [...s.covers].sort((a, b) => a - b).join())).size).toBe(157); expect(new Set(SPOTS.map((s) => `${s.x.toFixed(3)} ${s.z.toFixed(3)}`)).size).toBe(157);
  });
  it('pays what every casino in Europe pays, and keeps one part in 37 of every bet alike', () => {
    for (const [covers, pays] of [[[17], 35], [[17, 20], 17], [[13, 14, 15], 11], [[0, 1, 2, 3], 8], [[13, 14, 15, 16, 17, 18], 5]] as const) expect(paysOn(SPOTS[on(...covers)])).toBe(pays);
    SPOTS.forEach((s, i) => { let back = 0; for (let n = 0; n < 37; n++) back += backOn([[i, 10]], n); expect(back, s.says).toBeCloseTo(360, 9); });
  });
  it('lets neighbours touch, and only neighbours', () => {
    for (const s of SPOTS.filter((q) => q.kind === 'split' && q.covers[0] > 0)) { const [a, b] = s.covers; expect(b - a === 3 || (b - a === 1 && a % 3 !== 0), s.says).toBe(true); }
    for (const s of SPOTS.filter((q) => q.kind === 'corner')) expect(s.covers.map((n) => n - s.covers[0])).toEqual([0, 1, 3, 4]);
  });
  it('reads the mouse to the nearest bet, and nothing beside the cloth', () => {
    SPOTS.forEach((s, i) => expect(nearestSpot(s.x, s.z), s.says).toBe(i));
    const red = SPOTS.findIndex((s) => s.says === 'Red'); expect(nearestSpot(SPOTS[red].x + CLOTH.column * 0.8, SPOTS[red].z + 0.03)).toBe(red); expect(nearestSpot(0.6, 0)).toBe(-1); expect(nearestSpot(0, 0.45)).toBe(-1);
  });
  it('can be walked with four keys: every bet is reached, and each step goes the way it was asked', () => {
    const seen = new Set([on(17)]), todo = [on(17)];
    for (let i = todo.pop(); i !== undefined; i = todo.pop()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = stepSpot(i, dx, dz); if (k !== i) expect((SPOTS[k].x - SPOTS[i].x) * dx + (SPOTS[k].z - SPOTS[i].z) * dz).toBeGreaterThan(0); if (!seen.has(k)) { seen.add(k); todo.push(k); } }
    expect(seen.size).toBe(157); expect(SPOTS[stepSpot(on(17), -1, 0)].covers).toEqual([17, 20]); expect(SPOTS[stepSpot(on(17), 1, 0)].covers).toEqual([14, 17]); expect(SPOTS[stepSpot(on(17), 0, 1)].covers).toEqual([17, 18]);
  });
});

describe('the croupier', () => {
  it('takes a bet up the steps to the most for one spot, four of them to the most for one spin, and down again while the wheel is still', () => {
    const c = table(17, 3), me = (): NonNullable<Wheel['sides'][0]> => c.wheel.sides[0]!; me().chips = 300;
    expect(c.ask(3, 'ready')).toBe(false); expect(c.ask(9, 'put', 1)).toBe(false); expect(c.ask(3, 'put', 999)).toBe(false); expect(c.ask(3, 'take', on(17))).toBe(false);
    for (const n of [17, 18, 19, 20]) for (let i = 0; i < 6; i++) expect(c.ask(3, 'put', on(n))).toBe(i < 3);
    expect([me().chips, me().bets]).toEqual([100, [17, 18, 19, 20].map((n) => [on(n), TOP])]); expect(staked(me().bets)).toBe(MOST); expect(c.ask(3, 'put', on(21))).toBe(false); expect(c.ask(3, 'take', on(17))).toBe(true); expect([me().chips, staked(me().bets)]).toEqual([130, 170]);
    for (const n of [17, 18, 19, 20]) while (c.ask(3, 'take', on(n))); expect([me().chips, me().bets]).toEqual([300, []]);
  });
  it('fills a spin up with what is left of the limit, and goes back to whole steps', () => {
    const c = table(17, 3), s = c.wheel.sides[0]!; s.chips = 500; s.bets = [[on(1), 50], [on(2), 50], [on(3), 50], [on(4), 20]]; c.ask(3, 'put', on(17)); c.ask(3, 'put', on(17)); expect(c.ask(3, 'put', on(17))).toBe(true); expect(s.bets.at(-1)).toEqual([on(17), 10]); expect(c.ask(3, 'put', on(17))).toBe(true); expect(s.bets.at(-1)).toEqual([on(17), 20]); expect(c.ask(3, 'put', on(17))).toBe(true); expect(s.bets.at(-1)).toEqual([on(17), 30]); expect(c.ask(3, 'put', on(17))).toBe(false); c.ask(3, 'take', on(17)); expect(s.bets.at(-1)).toEqual([on(17), 20]); s.bets = []; s.before = [[on(1), 100]]; expect(c.ask(3, 'again')).toBe(false); s.before = [[on(1), 50]]; expect(c.ask(3, 'again')).toBe(true);
    expect(isWheel(c.wheel)).toBe(true); expect(isWheel({ ...c.wheel, sides: [{ ...s, bets: SPOTS.map((_, i) => [i, 1]) }, null, null, null, null, null] })).toBe(true); expect(isWheel({ ...c.wheel, sides: [{ ...s, bets: [[1, MOST + 1]] }, null, null, null, null, null] })).toBe(false);
  });
  it('spins at once for one, pays the stake back with the win, and offers the same bets again', () => {
    const c = table(20, 0), red = SPOTS.findIndex((s) => s.says === 'Red'); c.ask(0, 'put', on(17, 20)); c.ask(0, 'put', red); c.ask(0, 'ready');
    expect([c.wheel.rolling, c.wheel.number, c.wheel.spin]).toEqual([true, 20, 1]); for (const a of ASKS) if (a !== 'leave' && a !== 'stir') expect(c.ask(0, a, red), a).toBe(false);
    expect(c.tick(ROLL - 1)).toBe(false); expect(c.tick(1.1)).toBe(true); const s = c.wheel.sides[0]!;
    expect([c.wheel.rolling, c.wheel.last, s.won, s.chips, s.bets]).toEqual([false, [20], 160, 260, []]);
    expect(c.ask(0, 'again')).toBe(true); expect([s.bets, s.chips]).toEqual([[[on(17, 20), 10], [red, 10]], 240]); expect(c.ask(0, 'again')).toBe(false);
  });
  it('waits for everybody, but only as long as the clock runs', () => {
    const c = table(5, 1, 2); c.ask(1, 'put', on(5)); c.ask(1, 'ready'); expect(c.wheel.rolling).toBe(false); expect(c.ask(1, 'put', on(5))).toBe(false);
    c.tick(0.1); expect(c.tick(BETTING - 1)).toBe(false); expect(c.tick(1.1)).toBe(true); expect(c.wheel.rolling).toBe(true); c.tick(ROLL + 1); expect(c.wheel.sides[0]!.won).toBe(350); expect(c.wheel.sides[1]!.won).toBeNull();
    c.ask(1, 'put', on(5)); c.ask(2, 'put', on(6)); c.ask(1, 'ready'); c.ask(2, 'ready'); expect(c.wheel.rolling).toBe(true);
  });
  it('spins by itself at zero and begins again, alone or not, with bets or without, until nobody is left', () => {
    const c = table(5, 1); expect(c.rest).toBe(BETTING); for (let spin = 1; spin < 4; spin++) { if (spin === 2) c.ask(1, 'put', on(5)); c.tick(0.01); expect(c.tick(BETTING - 1)).toBe(false); expect(c.tick(1)).toBe(true); expect(c.wheel).toMatchObject({ rolling: true, spin }); expect(c.tick(ROLL - 1)).toBe(false); expect(c.tick(1.1)).toBe(true); expect(c.wheel.last).toHaveLength(spin); expect(c.wheel.sides[0]!.won).toBe(spin === 2 ? 350 : null); }
    c.ask(1, 'leave'); expect(c.rest).toBeNull(); expect(c.tick(999)).toBe(false); expect(c.wheel.rolling).toBe(false);
  });
  it('goes on without whoever leaves or is gone, and has room for six', () => {
    const c = table(5, 1, 2); c.ask(1, 'put', on(5)); c.ask(1, 'ready'); expect(c.keep((w) => w !== 2)).toBe(true); expect(c.wheel.rolling).toBe(true); expect(c.keep((w) => w !== 2)).toBe(false);
    const d = table(5, 1, 2); d.ask(1, 'put', on(5)); d.ask(1, 'ready'); d.ask(2, 'leave'); expect(d.wheel.rolling).toBe(true);
    const full = table(1, 0, 1, 2, 3, 4, 5); expect(full.ask(6, 'join')).toBe(false); expect(full.ask(5, 'join')).toBe(false); expect(sideOf(full.wheel, 5)).toBe(5); expect(full.wheel.sides).toHaveLength(PLAYERS);
  });
  it('never makes or loses a chip in a thousand spins, and lends another hundred to whoever has none', () => {
    let n = 7; const next = (m: number): number => { n = (n * 16807) % 2147483647; return n % m; }, c = table(() => next(37), 0, 1); let broke = 0;
    for (let k = 0; k < 1000; k++) {
      const had = [0, 1].map((w) => c.wheel.sides[w]!.chips);
      for (const w of [0, 1]) { for (let i = 0; i <= next(5); i++) c.ask(w, 'put', next(SPOTS.length)); if (!c.wheel.sides[w]!.bets.length) c.ask(w, 'put', 3); }
      const bets = [0, 1].map((w) => structuredClone(c.wheel.sides[w]!.bets)); for (const w of [0, 1]) { expect(had[w]).toBe(c.wheel.sides[w]!.chips + staked(bets[w])); c.ask(w, 'ready'); }
      expect(isWheel(JSON.parse(JSON.stringify(c.wheel)))).toBe(true); c.tick(0.01); c.tick(ROLL);
      for (const w of [0, 1]) { const left = had[w] - staked(bets[w]) + backOn(bets[w], c.wheel.last[0]); expect(c.wheel.sides[w]!.chips).toBe(left); if (left < 10) { broke++; c.wheel.sides[w]!.chips = 100; } }
    }
    expect(broke).toBeGreaterThan(3); expect(c.wheel.last).toHaveLength(10);
  });
  it('carries on a spin that another host began', () => {
    const a = table(8, 0); a.ask(0, 'put', on(8)); a.ask(0, 'ready'); a.tick(3); const b = new Croupier(() => 9); b.adopt(a.wheel); expect(b.tick(ROLL - 0.5)).toBe(false); expect(b.tick(1)).toBe(true); expect(b.wheel.sides[0]!.won).toBe(350);
  });
  it('draws every number there is', () => { const seen = new Set<number>(); for (let i = 0; i < 3000; i++) seen.add(anyNumber()); expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i)); });
  it('believes only a table that can be', () => {
    const c = table(8, 0); c.ask(0, 'put', on(8)); const good = c.wheel, bad = (more: object): boolean => isWheel({ ...good, ...more });
    expect(isWheel(good)).toBe(true); expect(isWheel(null)).toBe(false); for (const more of [{ number: 37 }, { rolling: true }, { last: [40] }, { sides: [] }, { spin: -1 }, { sides: good.sides.map((s) => s && { ...s, bets: [[157, 10]] }) }, { sides: good.sides.map((s) => s && { ...s, chips: '9' }) }]) expect(bad(more), JSON.stringify(more)).toBe(false);
    expect(isMessage({ t: 'wheel', wheel: good })).toBe(true); expect(isMessage({ t: 'wheel', wheel: { ...good, spin: 1.5 } })).toBe(false);
    expect(isMessage({ t: 'bet', what: 1, spot: 156 })).toBe(true); for (const [what, spot] of [[10, 0], [-1, 0], [1, 157], [1, 0.5]]) expect(isMessage({ t: 'bet', what, spot })).toBe(false);
  });
});

describe('the card and the plates', () => {
  const c = table(20, 0); const say = (cursor: number, landed = false, reading = false): ReturnType<typeof tellBet> => tellBet(c.wheel, 0, cursor, landed, reading, key as never);
  it('name the bet, what it pays and how many numbers win it', () => {
    expect(say(on(17))).toEqual({ head: '17, black', foot: 'You have 100 coins to bet. V hides this help', lines: ['Bet 10 to win 350', 'Win if it lands on a glowing number.'] });
    const red = SPOTS.findIndex((s) => s.says === 'Red'); expect(say(red).lines).toEqual(['Bet 10 to win 10', 'Win if it lands on a glowing number.']); expect(say(on(17, 20)).head).toBe('17 or 20'); expect(say(on(1, 2, 3, 4, 5, 6)).head).toBe('1 to 6');
    expect([colourOf(0), colourOf(1), colourOf(2)]).toEqual(['Zero', '1, red', '2, black']);
  });
  it('say when the day, not the purse, is what stops them, and count what lies on the cloth', () => {
    const t = table(20, 0), foot = (held: number): string => tellBet(t.wheel, 0, 0, false, false, key as never, held).foot!; expect(foot(540)).toBe('You can bet 100 more today. V hides this help'); expect(foot(100)).toBe('You have 100 coins to bet. V hides this help');
    t.ask(0, 'put', on(17)); expect(foot(100)).toBe('You have 90 coins to bet. V hides this help');
  });
  it('say when a spot, or a spin, can take no more', () => {
    const t = table(20, 0), red = SPOTS.findIndex((s) => s.says === 'Red'), at = (cursor: number): [string, boolean] => { const p = wheelPlates(t.wheel, 0, cursor, key as never)[1]; return [p.says, p.lit]; }; t.wheel.sides[0]!.chips = 500; t.ask(0, 'put', on(17)); expect(at(on(17))).toEqual(['Raise to 20', true]); for (let i = 0; i < 5; i++) t.ask(0, 'put', on(17));
    expect([at(on(17)), at(red)]).toEqual([['Max 50', false], ['Bet 10', true]]); expect(tellBet(t.wheel, 0, on(17), false, false, key as never).lines).toEqual(['You bet 50 to win 1750', 'The most for one spot. Others are open.']); for (const n of [18, 19, 20]) while (t.ask(0, 'put', on(n))); expect([at(on(17)), at(red)]).toEqual([['Max 200', false], ['Max 200', false]]); expect(tellBet(t.wheel, 0, red, false, false, key as never).lines[0]).toBe('You have bet 200'); expect(tellBet(t.wheel, 0, on(17), false, false, key as never).lines).toEqual(['You bet 50 to win 1750', 'That is the most for one spin.']);
    t.ask(0, 'ready'); t.tick(0.01); t.tick(ROLL); expect(wheelPlates(t.wheel, 0, red, key as never).filter((p) => p.best).map((p) => p.says)).toEqual(['Same again']);
  });
  it('say whether it is the day or the purse that stops a bet', () => {
    const t = table(20, 0), s = t.wheel.sides[0]!, told = (held: number | null): string[] => [wheelPlates(t.wheel, 0, on(17), key as never, held)[1].says, tellBet(t.wheel, 0, on(17), false, false, key as never, held).lines[1]]; s.chips = 20; t.ask(0, 'put', on(17)); expect(told(500)[0]).toBe('Raise to 20'); t.ask(0, 'put', on(17)); expect(s.chips).toBe(0);
    expect(told(500)).toEqual(['Day limit', 'That is all you may bet today.']); for (const held of [20, null]) expect(told(held)).toEqual(['No coins', 'That is all your coins.']);
  });
  it('say that the wheel turns by itself while the clock runs', () => { const t = table(20, 0); t.ask(0, 'put', on(17)); expect(tellBet(t.wheel, 0, on(17), false, false, key as never, null, true).lines[1]).toBe('Spins at zero, or press R.'); expect(tellBet(t.wheel, 0, on(17), false, false, key as never).lines[1]).toBe('Press R when you are done.'); });
  it('follow the spin from the last bet to the money', () => {
    expect(wheelPlates(c.wheel, 0, on(20), key as never).map((p) => [p.says, p.lit])).toEqual([['Move', true], ['Bet 10', true], ['Take back', false], ['Spin', false], ['Leave', true]]);
    c.ask(0, 'put', on(20)); expect(say(on(20)).lines).toEqual(['You bet 10 to win 350', 'Press R when you are done.']); expect(wheelPlates(c.wheel, 0, on(20), key as never).filter((p) => p.best).map((p) => p.says)).toEqual(['Spin']); expect(wheelPlates(c.wheel, 0, on(20), key as never).map((p) => p.lit)).toEqual([true, true, true, true, true]);
    c.ask(0, 'ready'); expect(say(0).head).toBe('Watch the ball'); expect(say(0, true).head).toBe('20, black'); expect(wheelPlates(c.wheel, 0, on(20), key as never).map((p) => p.lit)).toEqual([false, false, false, false, true]);
    c.tick(0.01); c.tick(ROLL); expect(say(on(20), true, true)).toEqual({ head: 'You win 350', tone: 'win', foot: expect.any(String), lines: ['The ball fell on 20, black'] }); expect(say(on(20)).head).toBe('20, black'); expect(wheelPlates(c.wheel, 0, on(20), key as never)[3]).toMatchObject({ says: 'Same again', lit: true });
    c.ask(1, 'join'); c.ask(0, 'again'); expect(wheelPlates(c.wheel, 0, 0, key as never)[3].says).toBe('Ready'); c.ask(0, 'ready'); expect(say(0).head).toBe('You are in');
    expect(tellBet({ ...emptyWheel(), sides: c.wheel.sides.map(() => c.wheel.sides[0]) }, 9, 0, false, false, key as never).lines[0]).toBe('The table is full'); expect(mayAsk(c.wheel, 0, 'leave', 0)).toBe(true);
  });
});

describe('the wheel', () => {
  const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (k === 'brass' ? plain : () => plain) }) as unknown as Materials;
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }));
  afterAll(() => vi.unstubAllGlobals());
  const made = (): { v: WheelView; rotor: Object3D; shown: number[]; heard: string[] } => { const rotor = new Object3D(), shown: number[] = [], heard: string[] = [], v = new WheelView(mats, rotor, { show: (n) => { shown.splice(0, 99, ...n); } }); v.onBall = (w) => { heard.push(w); }; return { v, rotor, shown, heard }; };
  const go = (v: WheelView, s: number): void => { for (let t = 0; t < s; t += 0.02) v.update(0.02); };
  const chips = (v: WheelView): Vector3[] => { const m = v.group.children.find((o) => o instanceof InstancedMesh && o.count !== 37) as InstancedMesh, at = new Matrix4(); return Array.from({ length: m.count }, (_, i) => { m.getMatrixAt(i, at); return new Vector3().setFromMatrixPosition(at); }); };
  const down = (w: Wheel): number => thrown(seedOf(w.spin, w.number!, w.last), pocketOf(w.number!)).down;
  const ballOn = (v: WheelView, rotor: Object3D): number => { const b = v.group.children.find((o) => o instanceof Mesh && o.geometry instanceof SphereGeometry)!; return ORDER[pocketAt(Math.atan2(b.position.x - WHEEL.bowl.x, -b.position.z) + rotor.rotation.y)]; };
  const near = (v: WheelView, spot: number, r = 0.012): number => chips(v).filter((p) => Math.hypot(p.x - SPOTS[spot].x, p.z - SPOTS[spot].z) < r).length;

  it('shows chips on their bets, sweeps the losers, pays the winners, and remembers the number', () => {
    const { v, rotor, shown, heard } = made(), c = table(20, 0), tell = (): void => v.show(structuredClone(c.wheel)); v.who = 0; tell(); expect(chips(v)).toHaveLength(0); go(v, 0.1); expect(chips(v)).toHaveLength(changeFor(100, true).length);
    c.ask(0, 'put', on(20)); c.ask(0, 'put', on(20)); c.ask(0, 'put', on(1)); tell(); go(v, 1); expect([near(v, on(20)), near(v, on(1))]).toEqual([1, 1]); c.ask(0, 'take', on(20)); tell(); go(v, 1); expect(near(v, on(20))).toBe(1);
    c.ask(0, 'ready'); tell(); expect(heard).toEqual(['roll']); expect(v.rolling).toBe(true); go(v, down(c.wheel) - 0.5); expect(heard).toEqual(['roll']); expect(v.landed).toBe(false); go(v, 0.6); expect(heard).toEqual(['roll', 'land']); expect(v.falling).toBe(true); go(v, LINGERS); expect(v.falling).toBe(false); expect(rotor.rotation.y).not.toBe(0);
    c.tick(0.01); c.tick(ROLL); tell(); expect(shown).toEqual([20]); expect(ballOn(v, rotor)).toBe(20); go(v, 1); expect([near(v, on(20)), near(v, on(1))]).toEqual([1, 0]); go(v, 1.2); expect(near(v, on(20), 0.05)).toBeGreaterThan(3);
    go(v, 4); expect(near(v, on(20), 0.05)).toBe(0); expect(chips(v)).toHaveLength(payout(c.wheel.sides[0]!.chips, 0, true).length);
  });
  it('keeps the ball in its pocket while the wheel runs on, and lays it elsewhere when another table is looked at', () => {
    const { v, rotor } = made(), w = { ...emptyWheel(), spin: 3, number: 33, rolling: true }, ran: number[] = []; v.onRun = (pace) => { ran.push(pace); }; v.show(w); go(v, 2); expect(ran.at(-1)).toBeGreaterThan(0);
    v.show({ ...w, rolling: false, last: [33] }); expect(ran.at(-1)).toBe(0); for (let i = 0; i < 6; i++) { go(v, 1.7); expect(ballOn(v, rotor)).toBe(33); }
    v.show({ ...emptyWheel(), spin: 9, number: 4, last: [4] }); go(v, 0.1); expect(ballOn(v, rotor)).toBe(4); expect(v.falling).toBe(false);
  });
  it('is never still: it turns before anybody comes, between two spins and long after the last', () => {
    const { v, rotor } = made(), turns = (): number => { const was = rotor.rotation.y; go(v, 1); return rotor.rotation.y - was; };
    expect(turns()).toBeCloseTo(CRUISE, 1); go(v, 200); expect(turns()).toBeCloseTo(CRUISE, 1);
    v.show({ ...emptyWheel(), spin: 1, number: 12, rolling: true }); go(v, 20); v.show({ ...emptyWheel(), spin: 1, number: 12, last: [12] }); for (let i = 0; i < 4; i++) { expect(turns()).toBeGreaterThan(1.5); go(v, 20); } expect(turns()).toBeCloseTo(CRUISE, 1); expect(ballOn(v, rotor)).toBe(12);
  });
  it('draws the streak only behind a rolling ball, and the ring only for somebody who bets', () => {
    const { v } = made(), streak = (): boolean => v.group.children.some((o) => o instanceof Mesh && !(o instanceof InstancedMesh) && o.visible && o.material instanceof MeshBasicMaterial && o.material.vertexColors), ring = (): boolean => v.group.children.some((o) => o instanceof Mesh && o.visible && o.geometry instanceof TorusGeometry);
    expect([streak(), ring()]).toEqual([false, false]); const c = table(20, 0); v.who = 0; v.show(structuredClone(c.wheel)); go(v, 0.1); expect([streak(), ring()]).toEqual([false, true]);
    c.ask(0, 'put', on(20)); c.ask(0, 'ready'); v.show(structuredClone(c.wheel)); go(v, 2); expect([streak(), ring()]).toEqual([true, false]); c.tick(0.01); c.tick(ROLL); v.show(structuredClone(c.wheel)); expect(streak()).toBe(false);
  });
  it('has the clock standing between the last spins and the card, on the table and clear of the bowl', () => {
    const { v } = made(); v.group.updateMatrixWorld(true); const clock = new Box3().setFromObject((v as unknown as { timer: { group: Object3D } }).timer.group).translate(new Vector3(-WHEEL.x, -WHEEL.top, -WHEEL.z));
    expect(clock.max.y).toBeGreaterThan(0.18); expect(clock.min.y).toBeGreaterThan(-0.005); expect(clock.max.z).toBeLessThan(WHEEL.d / 2 + 0.05); expect(clock.max.x).toBeLessThan(SPINS.x - SPINS.w / 2 + 0.005); expect(clock.min.x).toBeGreaterThan(CLOTH.zero - CLOTH.column * 6 + 0.25);
    for (const x of [SPINS.x + SPINS.w / 2, clock.max.x]) expect(Math.hypot(x - WHEEL.bowl.x, SPINS.z - 0.07)).toBeGreaterThan(WHEEL.bowl.r);
  });
  it('tells the clock when bets are open, how long, and when they are closed', () => {
    const { v } = made(), c = table(20, 0), said: string[] = [], timer = (v as unknown as { timer: { say(d: Dial): void } }).timer; timer.say = ({ head, big }) => { said.push(`${head} ${big}`); }; const now = (left: number | null): string => { v.left = left; v.show(structuredClone(c.wheel)); v.update(0.02); return said.at(-1)!; };
    expect([now(null), now(24.2), now(4)]).toEqual(['BETS OPEN', 'BETS OPEN 25', 'LAST BETS 4']); c.ask(0, 'put', on(5)); c.ask(0, 'ready'); expect(now(14)).toBe('BETS CLOSED');
  });
  it('keeps every one of the last ten inside a box of its own', () => {
    const all = Array.from({ length: SPINS.many }, (_, i) => spinCell(i)); expect(new Set(all.map((c) => c.w)).size).toBe(1);
    all.forEach((a, i) => { expect(a.x).toBeGreaterThan(0); expect(a.x + a.w).toBeLessThan(1200); expect(a.y + a.h).toBeLessThan(560); for (const b of all.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true); });
  });
  it('knocks on brass and frets as the ball comes down, and never before', () => {
    const { v } = made(), w = { ...emptyWheel(), spin: 3, number: 8, rolling: true }, hits: string[] = []; v.onHit = (what) => { hits.push(what); }; v.show(w); const s = thrown(seedOf(3, 8, []), pocketOf(8)); go(v, s.rolls - 0.1); expect(hits).toEqual([]); go(v, s.down - s.rolls + 0.2); expect(hits).toEqual(s.hits.map((h) => h.what));
  });
  it('stacks what somebody has by its number, side by side on the felt, with none inside another', () => {
    const { v } = made(), c = table(20, 0); c.wheel.sides[0]!.chips = 1240; v.show(c.wheel); go(v, 0.1);
    const all = chips(v), feet = all.filter((p) => p.y < 0.006); expect(feet).toHaveLength(new Set(payout(1240, 0, true)).size); expect(all.length).toBeGreaterThan(feet.length);
    feet.forEach((a, i) => { expect(Math.abs(a.z)).toBeLessThan(CLOTH.d / 2 - 0.0205); for (const b of feet.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.0405); });
    for (const a of all) for (const b of all) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.02) expect(Math.abs(a.y - b.y)).toBeGreaterThan(0.0043);
  });
  it('keeps two people\u2019s chips on one number apart', () => {
    const { v } = made(), c = table(20, 0, 1); for (const w of [0, 1]) for (let i = 0; i < w + 2; i++) c.ask(w, 'put', on(8)); v.show(c.wheel); go(v, 1);
    const all = chips(v).filter((p) => Math.hypot(p.x - SPOTS[on(8)].x, p.z - SPOTS[on(8)].z) < 0.03), sides = [all.filter((p) => p.x > SPOTS[on(8)].x), all.filter((p) => p.x < SPOTS[on(8)].x)];
    expect(sides.map((s) => s.length)).toEqual([1, 1]); expect(sides[0][0].x - sides[1][0].x).toBeGreaterThan(0.041);
  });
  it('has room on every spot for a chip of all six guests, apart, and never on the words', () => {
    SPOTS.forEach((s, spot) => {
      for (let many = 1; many <= PLAYERS; many++) {
        const at = Array.from({ length: many }, (_, k) => chipAt(spot, k, many));
        at.forEach((a, i) => { for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${s.says}, ${many}`).toBeGreaterThan(0.041); });
        if (s.kind === 'number' && s.covers[0] > 0) { const c = cellOf(s.covers[0]); for (const a of at) { expect(Math.abs(a.x - c.x) + 0.0205, s.says).toBeLessThan(c.w / 2 + 0.001); expect(Math.abs(a.z - c.z) + 0.0205, s.says).toBeLessThan(c.d / 2 + 0.001); } }
        if ((s.kind === 'half' || s.kind === 'dozen') && many < 4) for (const a of at) expect(a.z - s.z).toBeGreaterThan(0.02);
      }
    });
  });
  it('rests the ring on top of your own pile, or on the cloth where you have none', () => {
    const { v } = made(), c = table(20, 0), ring = v.group.children.find((o) => o instanceof Mesh && o.geometry instanceof TorusGeometry)!; v.who = 0; v.cursor = on(17); c.wheel.sides[0]!.bets = [[on(17), 30]]; v.show(c.wheel); go(v, 2);
    const pile = chips(v).filter((p) => Math.hypot(p.x - ring.position.x, p.z - ring.position.z) < 0.004), over = ring.position.y - Math.max(...pile.map((p) => p.y)); expect(pile).toHaveLength(changeFor(30).length); expect(over).toBeGreaterThan(0.003); expect(over).toBeLessThan(0.006);
    v.cursor = on(20); go(v, 0.1); expect(ring.position.y).toBeLessThan(0.006); expect(Math.hypot(ring.position.x - SPOTS[on(20)].x, ring.position.z - SPOTS[on(20)].z)).toBeLessThan(0.001);
  });
  it('glows on the numbers you point at, then on those you bet on, then on the one that came, on the cloth and on the wheel alike', () => {
    const { v, rotor } = made(), c = table(20, 0), cloth = v.group.children.find((o) => o instanceof InstancedMesh && o.count === 37) as InstancedMesh, wheel = rotor.children[0] as InstancedMesh, tint = new Color();
    const bright = (m: InstancedMesh): number[] => Array.from({ length: 37 }, (_, n) => n).filter((n) => { m.getColorAt(n, tint); return tint.r > 0.2; }), alike = (...n: number[]): void => { expect(bright(cloth)).toEqual(n); expect(bright(wheel)).toEqual(n); };
    v.who = 0; v.cursor = on(17, 20); v.show(structuredClone(c.wheel)); go(v, 1); alike(17, 20); cloth.getColorAt(17, tint); expect(tint.r).toBeGreaterThan(0.4);
    c.ask(0, 'put', on(19, 20)); c.ask(0, 'ready'); v.show(structuredClone(c.wheel)); go(v, 1); alike(19, 20); wheel.getColorAt(19, tint); expect(tint.r).toBeGreaterThan(tint.g * 5); wheel.getColorAt(20, tint); expect(tint.g).toBeGreaterThan(tint.r * 0.3);
    go(v, down(c.wheel) + 0.2); c.tick(0.01); c.tick(ROLL); v.cursor = on(1); v.show(structuredClone(c.wheel)); let most = 0; for (let i = 0; i < 20; i++) { go(v, 0.1); cloth.getColorAt(20, tint); most = Math.max(most, tint.r); } expect(most).toBeGreaterThan(1); expect(bright(cloth)).toContain(1);
  });
  it('has every light face the guest, not the floor', () => {
    const { v, rotor } = made();
    for (const m of [v.group.children.find((o) => o instanceof InstancedMesh && o.count === 37) as InstancedMesh, rotor.children[0] as InstancedMesh]) {
      const g = m.geometry, at = g.getAttribute('position'), idx = g.index!, p = (i: number): Vector3 => new Vector3().fromBufferAttribute(at, idx.getX(i)); expect(idx.count).toBeGreaterThan(5);
      for (let i = 0; i < idx.count; i += 3) expect(p(i + 1).sub(p(i)).cross(p(i + 2).sub(p(i))).y).toBeGreaterThan(0);
    }
  });
  it('sends a chip home when a bet is lowered, and swaps small chips for a bigger one', () => {
    const { v } = made(), c = table(20, 0), bet = (n: number): void => { c.wheel.sides[0]!.bets = n ? [[on(17), n]] : []; v.show(structuredClone(c.wheel)); };
    bet(0); go(v, 0.1); const purse = chips(v).length; bet(30); go(v, 2); expect(near(v, on(17))).toBe(changeFor(30).length); bet(10); go(v, 0.2); expect(chips(v).length).toBeGreaterThan(purse + 1); go(v, 1); expect(near(v, on(17))).toBe(1); expect(chips(v)).toHaveLength(purse + 1);
    bet(50); go(v, 1.5); expect(near(v, on(17))).toBe(changeFor(50).length); bet(0); go(v, 1); expect(chips(v)).toHaveLength(purse);
  });
  it('lights the edge of a number and leaves its middle nearly dark, so it can still be read', () => {
    const { v } = made(), lit = v.group.children.find((o) => o instanceof InstancedMesh && o.count === 37) as InstancedMesh, at = lit.geometry.getAttribute('position'), ink = lit.geometry.getAttribute('color');
    for (let i = 0; i < at.count; i++) { const rim = Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i))) > 0.49; if (rim) expect(ink.getX(i)).toBe(1); else expect(ink.getX(i)).toBeLessThan(0.1); }
  });
  it('lays the marker round the winning number and never over it', () => {
    const { v } = made(); v.show({ ...emptyWheel(), spin: 4, number: 26, last: [26] }); go(v, 0.1); const marker = (v as unknown as { marker: Mesh }).marker, at = marker.geometry.getAttribute('position'), c = cellOf(26);
    expect(marker.visible).toBe(true); expect([marker.position.x, marker.position.z]).toEqual([c.x, c.z]); for (let i = 0; i < at.count; i++) expect(Math.abs(at.getX(i)) > c.w / 2 - 0.01 || Math.abs(at.getZ(i)) > c.d / 2 - 0.01).toBe(true);
  });
  it('puts the marker on the number for whoever walks in later', () => {
    const { v, heard } = made(); v.show({ ...emptyWheel(), spin: 4, number: 9, last: [9] }); go(v, 0.1); expect(heard).toEqual([]); expect(v.landed).toBe(true);
    const marker = v.group.children.filter((o) => o instanceof Mesh && o.visible && !(o instanceof InstancedMesh)); expect(marker.some((m) => Math.hypot(m.position.x - SPOTS[on(9)].x, m.position.z - SPOTS[on(9)].z) < 0.06)).toBe(true);
  });
  it('gives any win in chips', () => { for (let n = 0; n <= 1750; n++) expect(payout(n, 2).reduce((a, k) => a + KINDS[k].worth, 0)).toBe(n); expect(payout(30, 2)).toEqual(changeFor(30).map((k) => ownOf(k, 2))); expect([isRed(1), isRed(2)]).toEqual([true, false]); });
  it('knows which plate the mouse is on', () => {
    const { v } = made(); expect(v.plateAt(-0.37, 0.25)).toBe(-1); v.say({ head: '', lines: [] }, wheelPlates(emptyWheel(), 0, 0, key as never)); expect(new Set(Array.from({ length: 130 }, (_, i) => v.plateAt(0.27 - i * 0.01, 0.25)))).toEqual(new Set([-1, 0, 1, 2, 3, 4])); expect(v.plateAt(-0.37, 0)).toBe(-1);
  });
});

describe('the throw', () => {
  const some = Array.from({ length: 60 }, (_, i) => ({ n: i % 37, s: thrown(i * 7919 + 3, i % 37) })), at = (p: { a: number; r: number; y: number }): Vector3 => new Vector3(Math.sin(p.a) * p.r, p.y, -Math.cos(p.a) * p.r);
  it('ends in the pocket it was asked for, and stays there however long the wheel turns', () => { for (const { n, s } of some) for (const late of [0, 1, 20]) expect(pocketAt(s.ball(s.down + late).a - s.rotor(s.down + late))).toBe(n); });
  it('runs against the wheel, about ten times round, and slows down all the way', () => {
    for (const { s } of some) {
      expect(s.laps).toBeGreaterThan(8); expect(s.laps).toBeLessThan(14); let was = Infinity;
      for (let t = 0.5; t < s.rolls; t += 0.5) { const run = s.ball(t).a - s.ball(t - 0.5).a; expect(run).toBeGreaterThan(0); expect(run).toBeLessThan(was); was = run; expect(s.rotor(t) - s.rotor(t - 0.5)).toBeLessThan(0); expect(s.pace(t)).toBeGreaterThan(0); }
      const first = s.hits[0].t; expect(s.pace(first - 0.01)).toBeGreaterThan(0); expect(s.pace(first - 0.01)).toBeLessThan(s.pace(s.rolls)); expect(s.pace(first + 0.01)).toBe(0);
      expect(s.hits.at(-1)!.what).toBe('settle'); expect(s.hits.filter((h) => h.what === 'settle')).toHaveLength(1);
    }
  });
  it('is heard slowing without a break as it leaves the rim, silent from the first knock, and settling after the last', () => {
    for (const { s } of some) {
      const first = s.hits[0].t, leaves = s.pace(s.rolls), [last, settle] = s.hits.slice(-2); expect(s.pace(s.rolls - 1e-6)).toBeCloseTo(leaves, 4); expect(s.pace(0)).toBeGreaterThan(leaves * 1.5);
      expect(s.pace((s.rolls + first) / 2) / leaves).toBeCloseTo(0.7, 6); expect(s.pace(first - 1e-6) / leaves).toBeCloseTo(0.4, 3); expect(s.pace(first)).toBe(0);
      expect(settle.t - last.t).toBeGreaterThan(0.049); expect(s.down - settle.t).toBeLessThan(SETTLES + 1e-9);
    }
  });
  it('takes long enough to hope and not so long that anybody leaves', () => { for (const { s } of some) { expect(s.down).toBeGreaterThan(10); expect(s.down).toBeLessThan(18); } });
  it('never jumps, never sinks into the wheel, and ends lying on the floor of its pocket', () => {
    for (const { s } of some) {
      let was = at(s.ball(0)); for (let t = 0.004; t < s.down + 0.5; t += 0.004) { const now = at(s.ball(t)); expect(now.distanceTo(was)).toBeLessThan(0.022); expect(now.y).toBeGreaterThan(BOWL.floor + BALL - 0.002); was = now; }
      expect(s.rest.y).toBeCloseTo(BOWL.floor + BALL, 3); expect(s.rest.r).toBeGreaterThan(BOWL.hub); expect(s.rest.r).toBeLessThan(BOWL.mouth);
    }
  });
  it('knocks a diamond and at least two frets on its way, and no two throws alike', () => {
    for (const { s } of some) { expect(s.hits.some((h) => h.what === 'diamond')).toBe(true); expect(s.hits.filter((h) => h.what === 'fret').length).toBeGreaterThan(1); for (const h of s.hits) { expect(h.t).toBeGreaterThan(s.rolls); expect(h.t).toBeLessThanOrEqual(s.down); } }
    expect(new Set(some.map(({ s }) => `${s.down} ${s.rest.r} ${s.laps}`)).size).toBe(60);
  });
  it('is the same throw for everybody at the table', () => { const a = thrown(seedOf(4, 17, [3, 9]), 8), b = thrown(seedOf(4, 17, [3, 9]), 8); expect([a.down, a.rest]).toEqual([b.down, b.rest]); expect(seedOf(4, 17, [3, 9])).not.toBe(seedOf(4, 17, [9, 3])); });
  it('takes the wheel over from however it stood, without a jerk or a turn back', () => {
    const s = some[5].s;
    for (const from of [0, 2, -5]) for (const speed of [0, -0.5, -2.2]) { let was = handed(0, from, speed, s); expect(was).toBeCloseTo(from, 9); for (let t = 0.02; t < TAKES + 1; t += 0.02) { const now = handed(t, from, speed, s); expect(now).toBeLessThan(was + 1e-9); expect(was - now).toBeLessThan(0.09); was = now; } expect(pocketAt(handed(9, from, speed, s) - s.rotor(9))).toBe(0); }
  });
});
