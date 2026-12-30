import { Matrix4, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Rig } from '../src/characters/rig';
import { measure, standing } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';

function worn(g: BufferGeometry, rig: Rig): Vector3[] {
  const pose = standing(rig), name = [...Array(32).keys()].map((i) => rig.skeleton.bones[i].name), still = new Matrix4();
  const p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  return Array.from({ length: p.count }, (_, i) => {
    const out = new Vector3(), v = new Vector3();
    for (let k = 0; k < 4; k++) out.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(pose.get(name[si.getComponent(i, k)]) ?? still), sw.getComponent(i, k));
    return out;
  });
}

describe.each(CAST.map((make) => make()))("the $name's clothes", (spec) => {
  const rig = new Rig(spec.bones), fig = measure(spec, rig), outfit = dressUp(fig, spec.wear, 0.013);

  it('are whole: every number real, every point held by its bones, every triangle joined to points that exist', () => {
    for (const { geometry: g, fabric } of outfit.meshes) {
      for (const [name, a] of Object.entries(g.attributes)) expect([...a.array].every(Number.isFinite), `${fabric.weave} ${name}`).toBe(true);
      const w = g.getAttribute('skinWeight'), n = g.getAttribute('normal');
      for (let i = 0; i < w.count; i++) {
        expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
      }
      expect(Math.max(...g.index!.array)).toBeLessThan(w.count);
    }
  });

  it('fit: no point strays from the guest, and the two sides match', () => {
    for (const { geometry, fabric } of outfit.meshes) {
      let left = 0, right = 0;
      for (const p of worn(geometry, rig)) {
        const { cape } = spec.wear, over = [cape?.cloth, cape?.lining].some((c) => c && c.weave === fabric.weave && c.color === fabric.color), arm = fig.arm.wrist.x + (over ? 0.19 : 0.09);
        expect(Math.abs(p.x), `${fabric.weave} at ${p.toArray().map((v) => v.toFixed(2))}`).toBeLessThan(arm);
        expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(rig.rest('head').y + 0.12);
        expect(Math.abs(p.z)).toBeLessThan(0.34);
        left = Math.max(left, p.x); right = Math.max(right, -p.x);
      }
      if (fabric.weave !== 'satin' && Math.max(left, right) > 0.14) expect(Math.abs(left - right)).toBeLessThan(0.03);
    }
  });

  it('are not too heavy to draw', () => {
    expect(outfit.meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0)).toBeLessThan(spec.wear.cape ? 49000 : 42000);
    expect(outfit.meshes.length).toBeLessThanOrEqual(9);
  });
});
