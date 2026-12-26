import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { closed, graspOf, heldAt, JOINTS } from '../src/characters/grasp';
import { Rig } from '../src/characters/rig';

/** How near two stretches of line come to each other, by looking along both. */
const apart = (a: Vector3, b: Vector3, c: Vector3, d: Vector3): number => {
  let best = 9;
  const p = new Vector3(), q = new Vector3();
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) best = Math.min(best, p.lerpVectors(a, b, i / 24).distanceTo(q.lerpVectors(c, d, j / 24)));
  return best;
};

describe.each(CAST.map((make) => [make().name, make] as const))('the hands of the %s', (_, make) => {
  const spec = make();
  it.each([['the stem of a coupe', 0.0045], ['a tumbler', 0.033], ['the shaker', 0.0435]])('close round %s and not through it', (_what, thin) => {
    const k = Math.min(1.5, Math.max(1, spec.paws.grip.half / 0.042)), r = thin * k;
    for (const [s, side] of [['L', 1], ['R', -1]] as const) {
      const rig = new Rig(spec.bones), g = graspOf(spec.paws.grip, r), turns = [new Quaternion(), new Quaternion(), new Quaternion()] as [Quaternion, Quaternion, Quaternion];
      closed(g, spec.paws.grip, side, turns);
      JOINTS.forEach((n, i) => rig.bone(`${n}${s}`).quaternion.copy(turns[i]));
      rig.bone('root').updateMatrixWorld(true);
      const at = new Vector3(), turn = new Quaternion(), hand = rig.bone(`hand${s}`);
      heldAt(g, side, at, turn);
      const up = new Vector3(0, 1, 0).applyQuaternion(turn), low = hand.localToWorld(at.clone().addScaledVector(up, -0.05 * k)), high = hand.localToWorld(at.clone().addScaledVector(up, 0.05 * k));
      let fingers = 9, thumb = 9;
      for (const p of spec.paws.glove) {
        if (p.joint === undefined || !p.ends || p.bone !== `hand${s}`) continue;
        const [a, b] = p.ends.map((e) => rig.bone(p.joint!).localToWorld(new Vector3(...e).sub(rig.rest(p.joint!)))), gap = apart(a, b, low, high) - Math.min(...p.radii!) - r;
        expect(gap, p.name).toBeGreaterThan(-0.009 * k);
        if (p.joint.startsWith('handThumb')) thumb = Math.min(thumb, gap); else fingers = Math.min(fingers, gap);
      }
      expect(fingers).toBeLessThan(0.006); expect(thumb).toBeLessThan(0.012);
    }
  });
});
