import { Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { WRIST, type Gesture } from '../src/characters/gesture';
import { graspOf } from '../src/characters/grasp';
import { BITE, Holder, SIP, TOAST, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { CUFF, putOn } from '../src/characters/worn';
import { TREATS } from '../src/play/snacks';

const over = (end: number): number[] => Array.from({ length: 35 }, (_, i) => (i / 34) * (end - 0.01));
const HOLDS: Hold[] = [
  ...TREATS.flatMap((_, which) => over(BITE).map((bite): Hold => ({ what: 'snack', which, left: 0.8, bite }))),
  ...[1, 8, 9].flatMap((which) => over(SIP).map((sip): Hold => ({ what: 'glass', which, left: 0.6, sip, toast: null }))),
  ...over(TOAST).map((toast): Hold => ({ what: 'glass', which: 1, left: 0.6, sip: null, toast })),
  ...over(5).map((t): Hold => ({ what: 'mix', which: 9, t })),
];

describe.each(CAST.map((make) => [make().name, make] as const))('the wrists of the %s', (_name, make) => {
  it('never fold, whatever is eaten, drunk or made', () => {
    const spec = make(), h = new Holder(spec, new Rig(spec.bones), new Group(), null as never) as unknown as { pose(h: Hold, seated: boolean): Gesture; treat: unknown; size: number };
    for (const hold of HOLDS) {
      if (hold.what === 'snack') h.treat = graspOf(spec.paws.grip, TREATS[hold.which].r * h.size);
      const g = h.pose(hold, false);
      g.arms.forEach((a, i) => { if (g.uses[i] && (a.share ?? 1) > 0.05) expect(a.fingers.angleTo(a.fore), JSON.stringify(hold)).toBeLessThan(WRIST + 0.05); });
    }
  });
  it('have the glove go with the sleeve where they do bend', () => {
    const spec = make(), rig = new Rig(spec.bones), p = new Vector3();
    putOn(rig, spec);
    for (const s of ['L', 'R']) {
      const fore = rig.indexOf(`fore${s}`), wrist = rig.rest(`hand${s}`), arm = rig.rest(`fore${s}`).clone().sub(wrist).normalize();
      let cuff = 0;
      rig.root.updateMatrixWorld(true);
      for (const m of rig.bone(`hand${s}`).children) if (m instanceof Mesh) {
        const at = m.geometry.getAttribute('position'), bones = m.geometry.getAttribute('skinIndex'), pulls = m.geometry.getAttribute('skinWeight');
        for (let i = 0; i < at.count; i++) if (p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).sub(wrist).dot(arm) > CUFF * 0.6) {
          cuff++;
          let k = 0;
          for (let j = 0; j < 4; j++) if (bones.getComponent(i, j) === fore) k += pulls.getComponent(i, j);
          expect(k).toBeCloseTo(1);
        }
      }
      expect(cuff).toBeGreaterThan(20);
    }
  });
});
