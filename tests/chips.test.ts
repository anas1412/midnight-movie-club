import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { STAKES } from '../src/play/pays';
import { changeFor, Chips, KINDS, ownOf } from '../src/world/props/chips';

const worth = (kinds: readonly number[]): number => kinds.reduce((sum, k) => sum + KINDS[k].worth, 0);

describe('the chips', () => {
  it('make any sum the tables deal in, to the last coin', () => {
    for (let n = 0; n <= 3000; n++) for (const spare of [false, true]) expect(worth(changeFor(n, spare)), `${n}`).toBe(n);
  });
  it('make each bet one chip with its own number on it', () => { for (const bet of STAKES) expect(changeFor(bet).map((k) => KINDS[k].worth)).toEqual([bet]); });
  it('leave a purse with small ones to bet with, however rich it is', () => {
    for (const n of [200, 1000, 5000]) expect(changeFor(n, true).map((k) => KINDS[k].worth), `${n}`).toEqual(expect.arrayContaining([...STAKES]));
    expect(changeFor(1000, true).map((k) => KINDS[k].worth)).toEqual([500, 100, 100, 100, 50, 50, 20, 20, 10, 10, 10, 10, 5, 5, 5, 1, 1, 1, 1, 1]);
  });
  it('never fill the table, not even for a fortune', () => { expect(changeFor(1e9).length).toBe(40); });
  it('tell six guests at the wheel apart, each with small chips of their own colour', () => {
    for (const worth of [1, 5, 10, 20]) { const own = Array.from({ length: 6 }, (_, i) => KINDS[ownOf(changeFor(worth)[0], i)]); expect(own.map((k) => k.worth)).toEqual(Array(6).fill(worth)); expect(new Set(own.map((k) => k.body)).size).toBe(6); }
    const house = KINDS.filter((k) => !k.own); expect(new Set(house.map((k) => k.body)).size).toBe(house.length); expect(ownOf(changeFor(50)[0], 3)).toBe(changeFor(50)[0]);
  });
});

describe('a table full of chips', () => {
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }));
  afterAll(() => vi.unstubAllGlobals());
  const faces = (m: InstancedMesh): string[] => Array.from({ length: m.count }, (_, i) => { const c = m.geometry.getAttribute('cell'); return `${c.getX(i)},${c.getY(i)}`; });
  it('shows a different face for every kind, and all of them on the sheet', () => {
    const chips = new Chips(0.02, 0.004, 40); KINDS.forEach((_, k) => chips.put(k, 0, 0, 0, 0)); chips.done();
    const seen = faces(chips.mesh); expect(new Set(seen).size).toBe(KINDS.length); for (const at of seen) for (const v of at.split(',').map(Number)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('is laid afresh every time, and takes no more than there is room for', () => {
    const chips = new Chips(0.02, 0.004, 3), at = new Matrix4(); for (let i = 0; i < 5; i++) chips.put(0, i, 0.5, 2, 0); chips.done(); expect(chips.mesh.count).toBe(3);
    chips.clear(); chips.put(5, 7, 0.5, 2, 1); chips.done(); expect(chips.mesh.count).toBe(1); chips.mesh.getMatrixAt(0, at); expect(new Vector3().setFromMatrixPosition(at).toArray()).toEqual([7, 0.5, 2]);
  });
});
