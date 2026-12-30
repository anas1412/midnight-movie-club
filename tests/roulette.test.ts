import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isMessage } from '../src/net/protocol';
import { colourOf, tellBet, wheelPlates } from '../src/play/roulette';
import { anyNumber, ASKS, backOn, BETTING, Croupier, emptyWheel, isWheel, mayAsk, MOST, nearestSpot, paysOn, PLAYERS, pocketOf, ROLL, sideOf, SPOTS, staked, START, stepSpot, type Wheel } from '../src/play/wheel';
import { ballAt, LANDS, payout, WheelView } from '../src/play/wheelview';
import { changeFor, KINDS, ownTen } from '../src/world/props/chips';
import type { Materials } from '../src/render/materials/library';
import { CLOTH, isRed, ORDER, WHEEL } from '../src/world/props/wheel-table';

const on = (...covers: number[]): number => SPOTS.findIndex((s) => s.covers.length === covers.length && s.covers.every((n) => covers.includes(n)));
const key = (a: string): string => ({ interact: 'E', use: 'R', drop: 'X', left: 'A', right: 'D', back: 'S', forward: 'W', jump: 'Space', view: 'V' })[a] ?? '?';
const table = (number: number | (() => number), ...who: number[]): Croupier => { const c = new Croupier(typeof number === 'number' ? () => number : number); c.wheel = emptyWheel('house'); for (const w of who) c.ask(w, 'join'); return c; };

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
  it('takes bets of ten, up to the most for one spin, and gives them back while the wheel is still', () => {
    const c = table(17, 3), me = (): NonNullable<Wheel['sides'][0]> => c.wheel.sides[0]!;
    expect(c.ask(3, 'ready')).toBe(false); expect(c.ask(9, 'put', 1)).toBe(false); expect(c.ask(3, 'put', 999)).toBe(false); expect(c.ask(3, 'take', on(17))).toBe(false);
    for (let i = 0; i < 6; i++) expect(c.ask(3, 'put', on(17))).toBe(i < 5);
    expect([me().chips, me().bets]).toEqual([50, [[on(17), MOST]]]); expect(c.ask(3, 'take', on(17))).toBe(true); expect([me().chips, staked(me().bets)]).toEqual([60, 40]);
    for (let i = 0; i < 4; i++) c.ask(3, 'take', on(17)); expect([me().chips, me().bets]).toEqual([START, []]);
  });
  it('spins at once for one, pays the stake back with the win, and offers the same bets again', () => {
    const c = table(20, 0), red = SPOTS.findIndex((s) => s.says === 'Red'); c.ask(0, 'put', on(17, 20)); c.ask(0, 'put', red); c.ask(0, 'ready');
    expect([c.wheel.rolling, c.wheel.number, c.wheel.spin]).toEqual([true, 20, 1]); for (const a of ASKS) if (a !== 'leave') expect(c.ask(0, a, red), a).toBe(false);
    expect(c.tick(ROLL - 1)).toBe(false); expect(c.tick(1.1)).toBe(true); const s = c.wheel.sides[0]!;
    expect([c.wheel.rolling, c.wheel.last, s.won, s.chips, s.bets]).toEqual([false, [20], 160, 260, []]);
    expect(c.ask(0, 'again')).toBe(true); expect([s.bets, s.chips]).toEqual([[[on(17, 20), 10], [red, 10]], 240]); expect(c.ask(0, 'again')).toBe(false);
  });
  it('waits for everybody, but only as long as the sand runs', () => {
    const c = table(5, 1, 2); c.tick(100); expect(c.wheel.rolling).toBe(false); c.ask(1, 'put', on(5)); c.ask(1, 'ready'); expect(c.wheel.rolling).toBe(false); expect(c.ask(1, 'put', on(5))).toBe(false);
    c.tick(0.1); expect(c.tick(BETTING - 1)).toBe(false); expect(c.tick(1.1)).toBe(true); expect(c.wheel.rolling).toBe(true); c.tick(ROLL + 1); expect(c.wheel.sides[0]!.won).toBe(350); expect(c.wheel.sides[1]!.won).toBeNull();
    c.ask(1, 'put', on(5)); c.ask(2, 'put', on(6)); c.ask(1, 'ready'); c.ask(2, 'ready'); expect(c.wheel.rolling).toBe(true);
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
      for (const w of [0, 1]) { const left = had[w] - staked(bets[w]) + backOn(bets[w], c.wheel.last[0]); expect(c.wheel.sides[w]!.chips).toBe(left < 10 ? START : left); if (left < 10) broke++; }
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
    expect(say(on(17))).toEqual({ head: '17, black', foot: 'You have 100 in chips. V turns this card over', lines: ['Bet 10 to win 350', 'Win if it lands on a glowing number.'] });
    const red = SPOTS.findIndex((s) => s.says === 'Red'); expect(say(red).lines).toEqual(['Bet 10 to win 10', 'Win if it lands on a glowing number.']); expect(say(on(17, 20)).head).toBe('17 or 20'); expect(say(on(1, 2, 3, 4, 5, 6)).head).toBe('1 to 6');
    expect([colourOf(0), colourOf(1), colourOf(2)]).toEqual(['Zero', '1, red', '2, black']);
  });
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
  const near = (v: WheelView, spot: number, r = 0.012): number => chips(v).filter((p) => Math.hypot(p.x - SPOTS[spot].x, p.z - SPOTS[spot].z) < r).length;

  it('carries the ball round the rim, down, and into the pocket of its number, however the rotor stands', () => {
    for (const n of [0, 17, 26, 36]) for (const turned of [0, 1, 4]) {
      const b = ballAt(LANDS, pocketOf(n), turned), a = Math.atan2(b.x - WHEEL.bowl.x, -b.z) + turned, slot = Math.round(((a / (Math.PI * 2)) * 37 + 74) % 37) % 37; expect(ORDER[slot]).toBe(n);
      const early = ballAt(1, pocketOf(n), turned); expect(Math.hypot(early.x - WHEEL.bowl.x, early.z)).toBeCloseTo(0.372, 3); expect(early.y).toBeGreaterThan(b.y);
    }
    let was = ballAt(0, 5, 0); for (let t = 0.02; t <= LANDS; t += 0.02) { const b = ballAt(t, 5, 0); expect(Math.hypot(b.x - was.x, b.y - was.y, b.z - was.z), `${t}`).toBeLessThan(0.12); was = b; }
  });
  it('shows chips on their bets, sweeps the losers, pays the winners, and remembers the number', () => {
    const { v, rotor, shown, heard } = made(), c = table(20, 0), tell = (): void => v.show(structuredClone(c.wheel)); v.who = 0; tell(); expect(chips(v)).toHaveLength(0); go(v, 0.1); expect(chips(v)).toHaveLength(changeFor(100, true).length);
    c.ask(0, 'put', on(20)); c.ask(0, 'put', on(20)); c.ask(0, 'put', on(1)); tell(); go(v, 1); expect([near(v, on(20)), near(v, on(1))]).toEqual([2, 1]); c.ask(0, 'take', on(20)); tell(); go(v, 1); expect(near(v, on(20))).toBe(1);
    c.ask(0, 'ready'); tell(); expect(heard).toEqual(['roll']); expect(v.rolling).toBe(true); go(v, LANDS - 0.5); expect(heard).toEqual(['roll']); go(v, 0.6); expect(heard).toEqual(['roll', 'land']); expect(rotor.rotation.y).not.toBe(0);
    c.tick(0.01); c.tick(ROLL); tell(); expect(shown).toEqual([20]); go(v, 1); expect([near(v, on(20)), near(v, on(1))]).toEqual([1, 0]); go(v, 1.2); expect(near(v, on(20), 0.05)).toBeGreaterThan(3);
    go(v, 4); expect(near(v, on(20), 0.05)).toBe(0); expect(chips(v)).toHaveLength(payout(c.wheel.sides[0]!.chips, 0, true).length);
  });
  it('keeps two people\u2019s chips on one number apart', () => {
    const { v } = made(), c = table(20, 0, 1); for (const w of [0, 1]) for (let i = 0; i < 3; i++) c.ask(w, 'put', on(8)); v.show(c.wheel); go(v, 1);
    const all = chips(v).filter((p) => Math.hypot(p.x - SPOTS[on(8)].x, p.z - SPOTS[on(8)].z) < 0.03), sides = [all.filter((p) => p.x > SPOTS[on(8)].x), all.filter((p) => p.x < SPOTS[on(8)].x)];
    expect(sides.map((s) => s.length)).toEqual([3, 3]); expect(sides[0][0].x - sides[1][0].x).toBeGreaterThan(0.041);
  });
  it('puts the marker on the number for whoever walks in later', () => {
    const { v, heard } = made(); v.show({ ...emptyWheel(), spin: 4, number: 9, last: [9] }); go(v, 0.1); expect(heard).toEqual([]); expect(v.landed).toBe(true);
    const marker = v.group.children.filter((o) => o instanceof Mesh && o.visible && !(o instanceof InstancedMesh)); expect(marker.some((m) => Math.hypot(m.position.x - SPOTS[on(9)].x, m.position.z - SPOTS[on(9)].z) < 0.06)).toBe(true);
  });
  it('gives any win in chips', () => { for (let n = 0; n <= 1750; n += 10) expect(payout(n, 2).reduce((a, k) => a + KINDS[k].worth, 0)).toBe(n); expect(payout(30, 2)).toEqual([KINDS.findIndex((k) => k.worth === 20), ownTen(2)]); expect([isRed(1), isRed(2)]).toEqual([true, false]); });
  it('knows which plate the mouse is on', () => {
    const { v } = made(); expect(v.plateAt(-0.37, 0.25)).toBe(-1); v.say({ head: '', lines: [] }, wheelPlates(emptyWheel(), 0, 0, key as never)); expect(new Set(Array.from({ length: 130 }, (_, i) => v.plateAt(0.27 - i * 0.01, 0.25)))).toEqual(new Set([-1, 0, 1, 2, 3, 4])); expect(v.plateAt(-0.37, 0)).toBe(-1);
  });
});
