import { MeshBasicMaterial, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import type { Materials } from '../src/render/materials/library';
import { palm } from '../src/world/props/comforts';

const plain = new MeshBasicMaterial();
const mats = { wood: () => plain, felt: () => plain, brass: plain } as unknown as Materials;

/** How far a palm reaches each way, over its pot's rim. */
function reach(options: Parameters<typeof palm>[1]): { x0: number; x1: number; z0: number; top: number } {
  const r = { x0: 0, x1: 0, z0: 0, top: 0 }, p = new Vector3();
  palm(mats, options).object.traverse((o) => {
    const at = (o as Mesh).geometry?.getAttribute('position');
    for (let i = 0; at && i < at.count; i++) {
      p.fromBufferAttribute(at as never, i).applyMatrix4((o.updateMatrix(), o.matrix));
      if (p.y < 0.35) continue;
      r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x); r.z0 = Math.min(r.z0, p.z); r.top = Math.max(r.top, p.y);
    }
  });
  return r;
}

describe('a palm in a corner', () => {
  it.each([1, 2, 5, 9])('keeps its leaves out of the walls and the furniture beside it, seed %i', (seed) => {
    const free = reach({ seed }), held = reach({ seed, spread: { x0: -0.325, x1: 0.325, z0: -0.39 } });
    expect(free.x1 - free.x0).toBeGreaterThan(1);
    expect(held.x0).toBeGreaterThan(-0.325);
    expect(held.x1).toBeLessThan(0.325);
    expect(held.z0).toBeGreaterThan(-0.39);
    // It grows up instead of out, and never through the ceiling.
    expect(held.top).toBeGreaterThan(free.top - 0.1);
    expect(held.top).toBeLessThan(2.2);
  });
});
