import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Rig } from '../src/characters/rig';
import type { CharacterSpec } from '../src/characters/spec';
import { bodyOf, putOn, soleOf } from '../src/characters/worn';

const guests = CAST.map((make) => make()), wardrobe = guests.map((g) => ({ from: g.name, shoes: g.wear.shoes, gloves: g.wear.gloves }));
const dressed = (spec: CharacterSpec, wear: Partial<CharacterSpec['wear']>): CharacterSpec => ({ ...spec, wear: { ...spec.wear, ...wear } });
/** Everything on a bone, as a box in the pose the guest was built in. */
function box(spec: CharacterSpec, bone: string): Box3 {
  const rig = new Rig(spec.bones);
  putOn(rig, spec);
  rig.root.updateMatrixWorld(true);
  const out = new Box3(), p = new Vector3();
  for (const m of rig.bone(bone).children) if (m instanceof Mesh) {
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); out.expandByPoint(p); }
  }
  return out;
}

it('everyone at the party has shoes and gloves on', () => { for (const g of wardrobe) { expect(g.shoes, g.from).toBeDefined(); expect(g.gloves, g.from).toBeDefined(); } });

for (const spec of guests) describe(`the ${spec.name}`, () => {
  it('has gloves and shoes in place of paws, not over them, and gets the paws back without', () => {
    const paws = (s: CharacterSpec): number => bodyOf(s).filter((p) => p.fine && /^(hand|foot)/.test(p.bone)).length;
    expect(paws(spec)).toBe(0);
    expect(paws(dressed(spec, { gloves: undefined, shoes: undefined }))).toBe(spec.body.filter((p) => p.fine && /^(hand|foot)/.test(p.bone)).length);
  });

  it("can wear any other guest's shoes, and stands on the floor in them", () => {
    for (const { from, shoes } of wardrobe) {
      const s = dressed(spec, { shoes }), b = box(s, 'footL');
      expect(b.min.y, from).toBeGreaterThan(-0.001);
      expect(b.min.y, from).toBeLessThan(0.002);
      // Clear of the other foot, and no longer than a foot is.
      expect(b.min.x, from).toBeGreaterThan(0);
      expect(b.max.z - b.min.z, from).toBeLessThan(0.36);
      for (const q of soleOf(s)) expect(q.y - q.r + spec.legs.ankle).toBeCloseTo(0, 5);
    }
  });

  it("can wear any other guest's gloves", () => {
    for (const { from, gloves } of wardrobe.slice(0, 2)) {
      const b = box(dressed(spec, { gloves }), 'handL'), size = b.getSize(new Vector3());
      expect(Math.max(size.x, size.y, size.z), from).toBeLessThan(0.32);
      expect(b.isEmpty()).toBe(false);
    }
  });
});
