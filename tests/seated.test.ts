import { Bone, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';

const cast = CAST.map((make) => make());

it('every skeleton has room for two eyes and two lids', () => {
  for (const s of cast) { const rig = new Rig(s.bones); for (let i = 0; i < 4; i++) { const b = new Bone(); rig.bone('head').add(b); rig.graft(b); } }
});

describe.each(cast.filter((s) => s.wear.skirt || s.wear.jacket?.long))('the $name on a seat', (spec) => {
  it('has the front of the skirt lying on the legs: over them, close to them, and in one piece', () => {
    const rig = new Rig(spec.bones), still = new Proxy({}, { get: () => () => 0 }) as Face, a = new Animator(rig, spec, still);
    const cloth = JSON.stringify(spec.wear.skirt?.cloth ?? spec.wear.jacket!.cloth), g = dressUp(measure(spec, rig), spec.wear, 0.013).meshes.find((m) => JSON.stringify(m.fabric) === cloth)!.geometry;
    for (let i = 0; i < 200; i++) a.update(1 / 60, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: true, seat: null, talking: 0 } as never);
    rig.root.updateMatrixWorld(true);
    const move = rig.skeleton.bones.map((o, i) => new Matrix4().multiplyMatrices(o.matrixWorld, rig.skeleton.boneInverses[i]));
    const p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), v = new Vector3();
    const now = Array.from({ length: p.count }, (_, i) => { const at = new Vector3(); for (let k = 0; k < 4; k++) at.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(move[si.getComponent(i, k)]), sw.getComponent(i, k)); return at; });
    const { hipWidth: x, ankle, shin } = spec.legs, knee = ankle + shin, r = spec.body.find((q) => q.name === 'thighL')!.radii![0], hip = rig.bone('thighL').getWorldPosition(new Vector3());
    const down = new Vector3(0, -1, 0).transformDirection(rig.bone('thighL').matrixWorld), up = new Vector3(0, 0, 1).transformDirection(rig.bone('thighL').matrixWorld);
    let seen = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) < 0.07 || Math.abs(p.getX(i)) > x + 0.03 || p.getY(i) > knee + 0.12 || p.getY(i) < knee - 0.02) continue;
      const off = now[i].clone().sub(hip).dot(up);
      expect(off).toBeGreaterThan(r * 0.7);
      expect(off).toBeLessThan(r + 0.06);
      expect(now[i].clone().sub(hip).dot(down)).toBeGreaterThan(0);
      seen++;
    }
    expect(seen).toBeGreaterThan(10);
    // No edge of the cloth on the legs is pulled out to a flap.
    const idx = g.index!, from = new Vector3(), to = new Vector3();
    for (let i = 0; i < idx.count; i += 3) for (const [m, n] of [[0, 1], [1, 2], [2, 0]]) {
      const b = idx.getX(i + m), c = idx.getX(i + n);
      if (p.getY(b) > knee + 0.12 || p.getY(c) > knee + 0.12 || p.getZ(b) < 0.07 || p.getZ(c) < 0.07) continue;
      expect(now[b].distanceTo(now[c]) - from.fromBufferAttribute(p, b).distanceTo(to.fromBufferAttribute(p, c))).toBeLessThan(0.02);
    }
  });
});
