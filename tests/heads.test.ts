import { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { nostrils } from '../src/characters/cast/heads';
import { Rig } from '../src/characters/rig';
import { fieldAt } from '../src/characters/sdf';
import { measure } from '../src/characters/tailoring/form';

const specs = CAST.map((make) => make());

describe.each(specs.filter((s) => s.body.some((p) => p.carve && p.bone === 'earL')))("the $name's ears", (spec) => {
  it('are cups: hollow in front, solid behind', () => {
    const ears = { prims: spec.body.filter((p) => p.bone === 'earL') }, whole = { prims: ears.prims.filter((p) => !p.carve) };
    let hollow = 0, left = 0;
    const [ear] = whole.prims;
    for (let x = ear.min[0]; x <= ear.max[0]; x += 0.005) for (let y = ear.min[1]; y <= ear.max[1]; y += 0.005) for (let z = ear.min[2]; z <= ear.max[2]; z += 0.005) {
      if (fieldAt(whole, x, y, z) > 0) continue;
      if (fieldAt(ears, x, y, z) > 0) hollow++; else left++;
    }
    expect(hollow).toBeGreaterThan((hollow + left) * 0.12);
    expect(left).toBeGreaterThan((hollow + left) * 0.3);
  });
});

describe.each(specs.filter((s) => s.body.some((p) => p.along)))("the $name's tail", (spec) => {
  const parts = spec.body.filter((p) => p.along), field = { prims: parts };
  it('is as thick at each joint as it was drawn, with no knuckle there', () => {
    for (const p of parts.slice(1)) {
      const [x, y, z] = p.ends![0];
      expect(-fieldAt(field, x, y, z)).toBeGreaterThan(p.radii![0] * 0.95);
      expect(-fieldAt(field, x, y, z)).toBeLessThan(p.radii![0] * 1.05 + 0.0012);
    }
  });
  it('keeps off the floor, and has a stretch for every bone', () => {
    expect(parts.length).toBe(spec.tailBones);
    expect(Math.min(...parts.map((p) => p.min[1]))).toBeGreaterThan(0.05);
  });
});

describe.each(specs.filter((s) => s.wear.bust))('the $name', (spec) => {
  it("has a woman's figure: a waist narrower than the hips, and a bust that stands out from it", () => {
    const { form, waist, hip, under } = measure(spec, new Rig(spec.bones));
    expect(form.level(waist).a).toBeLessThan(form.level(hip).a * 0.85);
    expect(form.point(under, 0.5, 0).p[2]).toBeGreaterThan(form.point(waist, 0.5, 0).p[2] + 0.02);
  });
});

it("the Monkey's nostrils lie in the skin of its nose, a pair of them, and no dark button sits over them", () => {
  const spec = specs.find((s) => s.name === 'Monkey')!, rig = new Rig(spec.bones), head = rig.rest('head'), f = { prims: spec.body.filter((p) => p.bone === 'head' && !p.paint) };
  const holes = nostrils(rig, spec.body, { at: [0.0125, 1.117, 0.21], r: 0.0058, lean: 0.55, color: 0 });
  expect(holes.length).toBe(2);
  for (const h of holes) expect(Math.abs(fieldAt(f, h.position.x + head.x, h.position.y + head.y, h.position.z + head.z))).toBeLessThan(0.001);
  expect(holes[0].position.x).toBeCloseTo(-holes[1].position.x, 5);
  const bare = new Rig(spec.bones);
  spec.dress!(bare, new Proxy({}, { get: () => () => new MeshBasicMaterial() }) as never, null);
  const before = bare.bone('head').children.filter((o): o is Mesh => o instanceof Mesh && Math.abs(o.position.x) < 0.02 && o.position.z > 0.17);
  expect(before.map((m) => Math.sign(Math.round(m.position.x * 1e4)))).toEqual([1, -1]);
});
