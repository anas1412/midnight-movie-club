import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { backAt, OPENING } from '../src/characters/cast/dragon';
import type { Face } from '../src/characters/face';
import { JUMP } from '../src/characters/jump';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';

const spec = CAST.map((make) => make()).find((s) => s.name === 'Dragon')!;

it("the Dragon's jacket lies where its wing openings are hemmed", () => {
  const p = dressUp(measure(spec, new Rig(spec.bones)), spec.wear, 0.0165).meshes.find((m) => m.fabric.weave === 'velvet')!.geometry.getAttribute('position');
  let seen = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), e = Math.hypot((x - OPENING.x) / OPENING.wide, (y - OPENING.y) / OPENING.high);
    if (e < 0.8 || e > 1.2 || p.getZ(i) > -0.115) continue;
    seen++;
    expect(Math.abs(p.getZ(i) - backAt(x, y))).toBeLessThan(0.006);
  }
  expect(seen).toBeGreaterThan(5);
});

it('its wings stay rooted in those openings, walking, running and jumping', () => {
  const still = new Proxy({}, { get: () => () => 0 }) as Face;
  for (const speed of [0, 1.15, 3.4]) {
    const rig = new Rig(spec.bones), a = new Animator(rig, spec, still), chest = rig.bone('chest'), c = rig.rest('chest');
    for (let f = 0; f < 200; f++) {
      const t = (f - 60) / 60;
      a.update(1 / 60, { speed, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0, jump: t >= 0 && t < JUMP ? t : null } as never);
      rig.root.updateMatrixWorld(true);
      const back = new Matrix4().copy(chest.matrixWorld).invert();
      // The top and the bottom of the edge where the skin goes in: always inside the shoulder.
      for (const [y, z] of [[0, 0], [-0.036 * 1.15, 0.004 * 1.15]]) {
        const p = new Vector3(0, y, z).applyMatrix4(rig.bone('wingL').matrixWorld).applyMatrix4(back).add(c);
        expect(Math.hypot((p.x - OPENING.x) / OPENING.wide, (p.y - OPENING.y) / OPENING.high, (p.z - backAt(OPENING.x, OPENING.y)) / OPENING.deep)).toBeLessThan(1);
      }
    }
  }
});
