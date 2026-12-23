import { Matrix4 } from 'three';
import { BERET } from '../src/characters/cast/cat';
import { beret } from '../src/characters/cast/fittings';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { drape, perch } from '../src/characters/cast/hats';
import { softHat } from '../src/characters/cast/fittings';
import { fieldAt , type Field } from '../src/characters/sdf';

for (const make of Object.values(CAST)) {
  const spec = make(), fine = spec.body.filter((p) => p.fine);
  describe(`the ${spec.name}'s hands and feet`, () => {
    it('are modelled finely, on bones the guest has', () => {
      const bones = new Set(spec.bones.map((b) => b.name));
      for (const end of ['handL', 'handR', 'footL', 'footR']) {
        expect(bones.has(end)).toBe(true);
        expect(fine.filter((p) => p.bone === end).length).toBeGreaterThan(5);
      }
    });
    it('stand on the floor, neither sunk in it nor hovering', () => {
      for (const end of ['footL', 'footR']) {
        const field = { prims: fine.filter((p) => p.bone === end) };
        let low = Infinity;
        for (const p of field.prims) for (let x = p.min[0]; x <= p.max[0]; x += 0.006) for (let z = p.min[2]; z <= p.max[2]; z += 0.006) {
          for (let y = -0.02; y < 0.03; y += 0.001) if (fieldAt(field, x, y, z) <= 0) { low = Math.min(low, y); break; }
        }
        expect(low).toBeGreaterThan(-0.008);
        expect(low).toBeLessThan(0.006);
      }
    });
  });
}

describe('soft hats', () => {
  for (const [name, x, z, r, wide] of [['Rat', 0, 0.036, 0.08, 0.104]] as const) it(`lie on the ${name}'s head all round, and leave its ears alone`, () => {
    const spec = CAST.map((m) => m()).find((s) => s.name === name)!, fit = drape(spec.body, x, z, r, () => wide);
    const p = softHat(fit, { high: 0.03, panels: 0, tile: 0.1 }).crown.getAttribute('position'), across = 73, ears = { prims: spec.body.filter((q) => !q.paint && q.bone.startsWith('ear')) };
    for (let i = 0; i < p.count; i++) {
      const row = Math.floor(i / across), [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
      // Its first rows are the band, set down into the fur; the rest is over the head, and the rim close to it.
      if (row === 0) expect(Math.abs(py - fit.head(px, pz))).toBeLessThan(0.008);
      if (row > 9) expect(py).toBeGreaterThan(fit.head(px, pz) + 0.004);
      if (row === 8) expect(py - fit.head(px, pz)).toBeLessThan(0.035);
      expect(fieldAt(ears, px + fit.x, py + fit.y, pz + fit.z)).toBeGreaterThan(-0.004);
    }
  });
});

describe("the Cat's beret", () => {
  it('sits on the head in front of the ears, touching neither the ears nor the eyes', () => {
    const spec = CAST.map((m) => m()).find((s) => s.name === 'Cat')!, solid = (f: (n: string) => boolean): Field => ({ prims: spec.body.filter((p) => !p.paint && !p.carve && f(p.bone)) });
    const fit = perch(spec.body, 0, BERET.z, BERET.band, BERET.tip), p = beret(BERET.band, BERET.r, BERET.high, BERET.low).applyMatrix4(new Matrix4().makeRotationX(BERET.tip).setPosition(fit.x, fit.y - BERET.sink, fit.z)).getAttribute('position');
    const ears = solid((n) => /^ear/.test(n)), head = solid((n) => n === 'head');
    let near = 9, least = 9, eye = 9;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      near = Math.min(near, fieldAt(ears, x, y, z));
      if (i >= 81 * 6) least = Math.min(least, fieldAt(head, x, y, z));
      for (const e of spec.eyes) eye = Math.min(eye, Math.hypot(x - e.pos[0], y - e.pos[1], z - e.pos[2]) - e.radius);
    }
    expect(near).toBeGreaterThan(0.001);
    expect(least).toBeGreaterThan(0.001);
    expect(eye).toBeGreaterThan(0.004);
  });
});
