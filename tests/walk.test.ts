import { Matrix4, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Animator } from '../src/characters/animator';
import type { Face } from '../src/characters/face';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';

/** The game walks at 1.15 m/s and runs at 2.1 (player/controller.ts). A walk taken frame by frame: how deep a leg ever goes into the skirt, and how high the hem ever rides, both in metres. */
function stroll(spec: ReturnType<(typeof CAST)[number]>, skirt: BufferGeometry, speed: number): { through: number; rides: number } {
  const rig = new Rig(spec.bones);
  const still = new Proxy({}, { get: () => () => 0 }) as Face, animator = new Animator(rig, spec, still), bones = rig.skeleton.bones;
  const p = skirt.getAttribute('position'), si = skirt.getAttribute('skinIndex'), sw = skirt.getAttribute('skinWeight');
  const shins = spec.body.filter((q) => /^shin/.test(q.bone) && q.ends && !q.paint), v = new Vector3(), at = new Vector3(), a = new Vector3(), b = new Vector3();
  let through = 0, rides = 0, hem = 9;
  const low: number[] = [];
  for (let i = 0; i < p.count; i++) { hem = Math.min(hem, p.getY(i)); if (p.getY(i) <= spec.legs.ankle + spec.legs.shin) low.push(i); }
  for (let frame = 0; frame < 150; frame++) {
    animator.update(1 / 60, { speed, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0 } as never);
    if (frame < 60 || frame % 4) continue;
    rig.root.updateMatrixWorld(true);
    const move = bones.map((o, i) => new Matrix4().multiplyMatrices(o.matrixWorld, rig.skeleton.boneInverses[i]));
    const legs = shins.map((q) => ({ a: new Vector3(...q.ends![0]).applyMatrix4(move[rig.indexOf(q.bone)]), b: new Vector3(...q.ends![1]).applyMatrix4(move[rig.indexOf(q.bone)]), r: q.radii! }));
    for (const i of low) {
      at.set(0, 0, 0);
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k)) at.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(move[si.getComponent(i, k)]), sw.getComponent(i, k));
      if (p.getY(i) < hem + 0.002) rides = Math.max(rides, at.y - p.getY(i));
      for (const l of legs) {
        a.subVectors(at, l.a); b.subVectors(l.b, l.a);
        const h = Math.max(0, Math.min(1, a.dot(b) / b.lengthSq())), gap = a.addScaledVector(b, -h).length() - (l.r[0] + (l.r[1] - l.r[0]) * h);
        through = Math.max(through, -gap);
      }
    }
  }
  return { through, rides };
}

describe.each(CAST.map((make) => make()).filter((s) => s.wear.skirt || s.wear.jacket?.long))("the $name's skirt, or the skirts of their coat", (spec) => {
  const skirt = dressUp(measure(spec, new Rig(spec.bones)), spec.wear, 0.013).meshes.find((m) => JSON.stringify(m.fabric) === JSON.stringify(spec.wear.skirt?.cloth ?? spec.wear.jacket!.cloth))!.geometry;
  it.each([0.6, 1.15, 2.1])('keeps their legs inside it and its hem down, at %f m/s', (speed) => {
    const { through, rides } = stroll(spec, skirt, speed);
    expect(through).toBeLessThan(0.002);
    expect(rides).toBeLessThan(0.13);
  });
});
