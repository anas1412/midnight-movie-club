import { MeshBasicMaterial, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BanditView, CHEERS, DONE, DOWN, lampsAt, reelAt, STOPS_AT } from '../src/play/banditview';
import { MACHINE } from '../src/world/props/bandit';
import { emptySlots, PLACES, STRIPS, type Slots } from '../src/play/reels';

const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (['wood', 'glow', 'felt', 'leather'].includes(String(k)) ? () => plain : plain) }) as never;
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }); });
afterAll(() => vi.unstubAllGlobals());
const STEP = (Math.PI * 2) / PLACES, round = (a: number): number => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
const make = (first = emptySlots()) => { const v = new BanditView(mats, { x: 0, z: 0, yaw: 0 }, [3, 8, 14]), log: string[] = []; v.onStop = (i) => log.push(`stop ${i}`); v.onDone = (p, b) => log.push(`done ${p} ${b}`); v.show(first); return { v, log, go: (s: number): void => { for (let t = 0; t < s; t += 0.02) v.update(0.02); } }; };
const pulled = (n: number, stops: Slots['stops'], back = 0): Slots => ({ ...emptySlots(), pull: n, stops, sides: [{ who: 0, chips: 0, ready: false, bet: 10, back }] });

describe('a reel', () => {
  it('turns one way without a jump, and comes to rest on its stop', () => {
    for (const [i, end] of STOPS_AT.entries()) { let was = reelAt(1.3, 7, i, 0); expect(round(was)).toBeCloseTo(1.3, 6); for (let t = 0.01; t < end; t += 0.01) { const now = reelAt(1.3, 7, i, t); expect(now).toBeGreaterThanOrEqual(was); expect(now - was).toBeLessThan(0.3); was = now; } expect(round(reelAt(1.3, 7, i, end + 1))).toBeCloseTo(7 * STEP, 6); }
  });
});

describe('the lever and the reels', () => {
  it('wait at the bottom for the answer, then turn, stop from left to right, and only then tell', () => {
    const { v, log, go } = make(); v.start(20); go(DOWN + 0.1); expect(log).toEqual([]); expect([v.stuck, v.turning]).toEqual([true, false]); v.show(pulled(1, [0, 0, 0], 1000)); go(0.1); expect([v.stuck, v.turning]).toEqual([false, true]); go(DONE + 0.1); expect(log).toEqual(['stop 0', 'stop 1', 'stop 2', 'done 0 1000']); expect(v.busy).toBe(false);
  });
  it('move for the others too, when somebody else pulls', () => { const { v, log, go } = make(); v.show(pulled(1, [1, 1, 1])); expect(v.gripping).toBe(true); go(DOWN + DONE + 0.2); expect(log.at(-1)).toBe('done -1 0'); });
  it('act out nothing for whoever only now looks at the machine', () => { const { v, log, go } = make(pulled(9, [2, 2, 2], 100)); go(1); expect(log).toEqual([]); expect(v.busy).toBe(false); });
  it('finish at once when the next pull is already there', () => { const { v, log, go } = make(); v.show(pulled(1, [1, 1, 1])); go(DOWN + 0.3); v.show(pulled(2, [0, 0, 0], 1000)); expect(log.at(-1)).toBe('done -1 0'); go(DOWN + DONE + 0.8); expect(log.at(-1)).toBe('done 0 1000'); });
  it('have the key that pulls on their own side of the cup, and the bet and getting up on the other', () => {
    const { v } = make(), key = { keys: ['E'], says: 'Pull', lit: true }; v.say({ head: 'Pull the lever', lines: [] }, [key, key, key]);
    const under = (x: number, z: number): unknown => v.pick(new Vector3(x, MACHINE.base + 0.4, MACHINE.stand - 0.06 + z), new Vector3(0, -1, 0)), side = Math.sign(MACHINE.lever.x) * 0.19;
    expect([under(side, -0.02), under(side, 0.02), under(-side, -0.02), under(-side, 0.02), under(0, 0)]).toEqual([0, 0, 1, 2, null]);
  });
  it('are heard whirring from the first turn, less with every reel that stops, and not once they stand', () => {
    const { v, go } = make(), heard: number[] = []; let since = NaN; v.onWhirl = (reels, t) => { if (reels && !heard.length) since = t; if (reels !== (heard.at(-1) ?? 0)) heard.push(reels); };
    v.start(20); go(DOWN + 0.4); expect(heard).toEqual([]); v.show(pulled(1, [1, 1, 1])); go(DONE + 0.2); expect(heard).toEqual([3, 2, 1, 0]); expect(since).toBeLessThan(0.05);
  });
  it('go back up when nothing came of it', () => { const { v, go } = make(); v.start(20); go(DOWN + 0.1); v.letGo(); go(1); expect([v.busy, v.gripping, v.turning]).toEqual([false, false, false]); });
});

describe('a win', () => {
  const win = (prize: number, back: number, stops: Slots['stops'], more = 12) => {
    const m = make(); let bell = 0, from = -1, pours = 0, fed = 0; m.v.onJackpot = (on, since) => { if (on) { bell += 0.02; if (from < 0) from = since; } }; m.v.onCoins = () => { pours++; }; m.v.onFeed = () => { fed++; };
    m.v.show(pulled(1, stops, back)); m.go(DOWN + DONE + 0.2); expect(m.log.at(-1)).toBe(`done ${prize} ${back}`); m.go(more); return { bell, from, pours, fed };
  };
  it('rings the real bell longer the bigger it is, from the start of the recording, and a loss makes no sound', () => {
    const moons = win(0, 1000, [0, 0, 0]), bells = win(2, 200, [3, 2, 3]), none = win(-1, 0, [1, 1, 1]);
    expect(moons.bell).toBeCloseTo(CHEERS[0], 0); expect(bells.bell).toBeCloseTo(CHEERS[2], 0); expect([moons.from, bells.from].every((t) => t >= 0 && t < 0.05)).toBe(true); expect([moons.pours, bells.pours]).toEqual([0, 0]); expect(none).toEqual({ bell: 0, from: -1, pours: 0, fed: 1 }); expect([moons.fed, bells.fed]).toEqual([1, 1]);
  });
  it('frames the row that counts in red, and in gold only over the pictures that won', () => {
    const cherry = STRIPS[0].indexOf('cherry'), plain = STRIPS[1].findIndex((f) => f !== 'cherry'), { v, go } = make(), gold = (): boolean[] => v.rows.map((m) => m.color.g > 0.5); go(0.1); expect(gold()).toEqual([false, false, false]); v.show(pulled(1, [cherry, plain, 0], 20)); go(DOWN + 0.5); expect(gold()).toEqual([false, false, false]); go(DONE + 0.2); expect(gold()).toEqual([true, false, false]); go(CHEERS[6] + 1); expect(gold()).toEqual([false, false, false]);
  });
  it('lets a cherry drop its coins without a bell', () => { const cherry = STRIPS[0].indexOf('cherry'), plain = STRIPS[1].findIndex((f) => f !== 'cherry'), won = win(6, 20, [cherry, plain, 0]); expect(won.bell).toBe(0); expect(won.pours).toBeGreaterThan(0); });
  it('has its lamps all along the edge of the front, and the same on both sides', () => { const all = lampsAt(); all.forEach((a, i) => { const b = all[all.length - 1 - i]; expect(a.x).toBeCloseTo(-b.x, 6); expect(a.y).toBeCloseTo(b.y, 6); expect(Math.abs(a.x)).toBeLessThan(MACHINE.w / 2); expect(a.y).toBeLessThan(MACHINE.h); }); });
});
