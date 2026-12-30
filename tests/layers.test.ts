import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, type Group } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { HATS } from '../src/characters/cast/millinery';
import { Rig } from '../src/characters/rig';
import { fieldAt } from '../src/characters/sdf';
import { measure } from '../src/characters/tailoring/form';
import { LAYER } from '../src/characters/tailoring/garments';
import { dressUp } from '../src/characters/tailoring/outfit';
import { dressed, EXTRAS } from '../src/characters/wardrobe';
import { CUFF } from '../src/characters/worn';

const names = CAST.map((make) => make().name), suits = CAST.map((_, k) => k + 1), extra = (name: string): number => EXTRAS.findIndex((e) => e.name === name) + 2;
const mats = { felt: () => new MeshPhysicalMaterial(), brass: new MeshStandardMaterial() } as never;

describe.each(names.map((name, i) => [name, i] as const))('what the %s wears, one thing over another', (_name, i) => {
  it('keeps the wrists inside the sleeves of every suit, all the way round', () => {
    for (const suit of suits) {
      const spec = dressed(i, [0, suit, 0, 0, 0]), rig = new Rig(spec.bones), fore = rig.indexOf('foreL'), elbow = rig.rest('foreL'), along = rig.rest('handL').clone().sub(elbow), long = along.length(), [r0, r1] = spec.body.find((p) => p.name === 'foreL')!.radii!, p = new Vector3();
      let seen = 0;
      along.normalize();
      for (const { geometry: g } of dressUp(measure(spec, rig), spec.wear, 0.02).meshes) {
        const at = g.getAttribute('position'), bones = g.getAttribute('skinIndex'), pulls = g.getAttribute('skinWeight');
        for (let n = 0; n < at.count; n++) {
          if (bones.getX(n) !== fore || pulls.getX(n) < 0.999) continue;
          const d = p.fromBufferAttribute(at, n).sub(elbow).dot(along);
          if (d < long - CUFF || d > long - 0.012) continue;
          expect(p.addScaledVector(along, -d).length(), `suit ${suit}`).toBeGreaterThan(r0 + (r1 - r0) * (d / long) + 0.001);
          seen++;
        }
      }
      if (spec.wear.jacket) expect(seen, `suit ${suit}`).toBeGreaterThan(20);
    }
  });

  it('has the pearls lie on top of the coat, not in it', () => {
    for (const suit of suits) {
      const spec = dressed(i, [0, suit, 0, 0, extra('String of pearls')]);
      if (spec.wear.beads === undefined || !spec.wear.jacket) continue;
      const fig = measure(spec, new Rig(spec.bones)), g = dressUp(fig, spec.wear, 0.03).meshes.find((m) => m.fabric.weave === 'pearl' && m.fabric.color === spec.wear.beads)!.geometry.getAttribute('position');
      for (let n = 0; n < g.count; n++) if (g.getY(n) < fig.form.level(fig.neck).y - 0.02) expect(fig.form.depth([g.getX(n), g.getY(n), g.getZ(n)]), `suit ${suit}`).toBeGreaterThan(LAYER.jacket);
    }
  });

  it('leaves the bow tie at home for a scarf, and only then', () => {
    for (const suit of suits) {
      const plain = dressed(i, [0, suit, 0, 0, 1]).wear.neck, scarfed = dressed(i, [0, suit, 0, 0, extra('White silk scarf')]).wear.neck;
      expect(scarfed, `suit ${suit}`).toEqual(plain?.kind === 'bow' ? undefined : plain);
    }
  });

  it('has a beret between the ears and not through them', () => {
    const spec = dressed(i), prims = spec.body.filter((p) => !p.paint && /^ear/.test(p.bone)), v = new Vector3();
    if (!prims.length) return;
    const rig = new Rig(spec.bones), rest = rig.rest('head'), hat = HATS.find((h) => h.name === 'Black beret')!.make(spec).put(rig, mats) as Group;
    hat.updateMatrix();
    hat.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const at = o.geometry.getAttribute('position');
      o.updateMatrix();
      for (let n = 0; n < at.count; n++) { v.fromBufferAttribute(at, n).applyMatrix4(o.matrix).applyMatrix4(hat.matrix).add(rest); expect(fieldAt({ prims }, v.x, v.y, v.z)).toBeGreaterThan(-0.003); }
    });
  });
});
