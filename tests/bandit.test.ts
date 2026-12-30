import { MeshBasicMaterial } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BanditView, DONE, DOWN, reelAt, STOPS_AT } from '../src/play/banditview';
import { emptySlots, PLACES, type Slots } from '../src/play/reels';

const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (['wood', 'glow', 'felt', 'leather'].includes(String(k)) ? () => plain : plain) }) as never;
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }); });
afterAll(() => vi.unstubAllGlobals());
const STEP = (Math.PI * 2) / PLACES, round = (a: number): number => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
const make = () => { const v = new BanditView(mats, { x: 0, z: 0, yaw: 0 }, [3, 8, 14]), log: string[] = []; v.onLatch = () => log.push('latch'); v.onStop = (i) => log.push(`stop ${i}`); v.onDone = (p, b) => log.push(`done ${p} ${b}`); v.show(emptySlots(), false); return { v, log, go: (s: number): void => { for (let t = 0; t < s; t += 0.02) v.update(0.02); } }; };
const pulled = (n: number, stops: Slots['stops'], back = 0): Slots => ({ ...emptySlots(), pull: n, stops, sides: [{ who: 0, chips: 0, ready: false, bet: 10, back }] });

describe('a reel', () => {
  it('turns one way without a jump, and comes to rest on its stop', () => {
    for (const [i, end] of STOPS_AT.entries()) { let was = reelAt(1.3, 7, i, 0); expect(round(was)).toBeCloseTo(1.3, 6); for (let t = 0.01; t < end; t += 0.01) { const now = reelAt(1.3, 7, i, t); expect(now).toBeGreaterThanOrEqual(was); expect(now - was).toBeLessThan(0.3); was = now; } expect(round(reelAt(1.3, 7, i, end + 1))).toBeCloseTo(7 * STEP, 6); }
  });
});

describe('the lever and the reels', () => {
  it('wait at the bottom for the answer, then turn, stop from left to right, and only then tell', () => {
    const { v, log, go } = make(); v.start(); go(DOWN + 0.1); expect(log).toEqual(['latch']); expect([v.stuck, v.turning]).toEqual([true, false]); v.show(pulled(1, [0, 0, 0], 1000), false); go(0.1); expect([v.stuck, v.turning]).toEqual([false, true]); go(DONE + 0.1); expect(log).toEqual(['latch', 'stop 0', 'stop 1', 'stop 2', 'done 0 1000']); expect(v.busy).toBe(false);
  });
  it('move for the others too, when somebody else pulls', () => { const { v, log, go } = make(); v.show(pulled(1, [1, 1, 1]), true); expect(v.gripping).toBe(true); go(DOWN + DONE + 0.2); expect(log.at(-1)).toBe('done -1 0'); });
  it('act out nothing for whoever only now looks at the machine', () => { const { v, log, go } = make(); v.forget(); v.show(pulled(9, [2, 2, 2], 100), false); go(1); expect(log).toEqual([]); expect(v.busy).toBe(false); });
  it('finish at once when the next pull is already there', () => { const { v, log, go } = make(); v.show(pulled(1, [1, 1, 1]), false); go(DOWN + 0.3); v.show(pulled(2, [0, 0, 0], 1000), false); expect(log.at(-1)).toBe('done -1 0'); go(DOWN + DONE + 0.8); expect(log.at(-1)).toBe('done 0 1000'); });
  it('go back up when nothing came of it', () => { const { v, go } = make(); v.start(); go(DOWN + 0.1); v.letGo(); go(1); expect([v.busy, v.gripping, v.turning]).toEqual([false, false, false]); });
});
