import { BoxGeometry, Color, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Texture, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { buildCharacter } from '../src/characters/body';
import { JUMP } from '../src/characters/jump';
import { RUN } from '../src/player/controller';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { lighterReady } from '../src/characters/lighter';
import { finishOf, mergeRigid, reachOf, standIn } from '../src/characters/merge';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';

/** Building and posing a guest takes a second or two, and several times that on a busy computer. Milliseconds. */
const SLOW = 30000;
const still = new Proxy({}, { get: () => () => 0 }) as Face;

describe("a guest's joined pieces", () => {
  it('put plain pieces of every colour in one mesh, and keep a textured one apart', () => {
    const rig = new Rig(CAST[0]().bones), red = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: 0xff0000 })), blue = new Mesh(new BoxGeometry(), new MeshPhysicalMaterial({ color: 0x0000ff, clearcoat: 1 }));
    const cloth = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() }));
    red.position.x = 1; blue.scale.x = -1;
    rig.bone('head').add(red, cloth); rig.bone('handL').add(blue);
    const { meshes, solid } = mergeRigid(rig);
    expect(meshes).toHaveLength(1);
    expect(solid).toHaveLength(3);
    expect(rig.bone('head').children.filter((c) => (c as Mesh).isMesh)).toHaveLength(1);
    // Each piece is where it was, with its faces still outward: also the mirrored one.
    const g = meshes[0].geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), at = [0, 1, 2].map(() => new Vector3()), way = new Vector3();
    expect(p.getX(0)).toBeCloseTo(rig.rest('head').x + 1.5);
    for (let i = 0; i < g.index!.count; i += 3) {
      at.forEach((v, k) => v.fromBufferAttribute(p, g.index!.getX(i + k)));
      const face = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0]));
      expect(face.dot(way.fromBufferAttribute(n, g.index!.getX(i)))).toBeGreaterThan(0);
    }
  });

  it('calls a material plain only when its colour and finish say all of it', () => {
    expect(finishOf(new MeshStandardMaterial({ roughness: 0.4, metalness: 1 }))).toEqual([0.4, 1, 0, 0]);
    for (const more of [{ transparent: true }, { sheen: 1 }, { emissive: 0xffffff }, { map: new Texture() }]) expect(finishOf(new MeshPhysicalMaterial(more))).toBeNull();
  });
});

describe.each(CAST.map((make) => make()))('the ball round the $name', (spec) => {
  it('holds every pose, so the guest is never left out of a picture they are in', () => {
    const rig = new Rig(spec.bones), animator = new Animator(rig, spec, still);
    const worn = dressUp(measure(spec, new Rig(spec.bones)), spec.wear, 0.03).meshes.map((m) => ({ geometry: m.geometry, color: new Color() }));
    const { whole } = standIn(rig, worn, []), ball = reachOf(whole.geometry), g = whole.geometry, p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    // Heads, hands, feet and tails are bare: each shape of the body by its own ends.
    const ends = spec.body.flatMap((q) => (q.ends ?? []).map((e, k) => ({ at: new Vector3(...e), r: q.radii![k], bone: rig.indexOf(q.bone) })));
    const v = new Vector3(), at = new Vector3();
    let out = 0;
    for (const motion of [{ speed: 0, seated: false }, { speed: RUN, seated: false }, { speed: 0, seated: false, jumps: true }, { speed: RUN, seated: false, jumps: true }, { speed: 0, seated: true }]) for (let f = 0; f < 90; f++) {
      animator.update(1 / 30, { ...motion, turn: 1, gazeYaw: 1, gazePitch: 0.5, seat: motion.seated ? { y: 0.45 } : null, talking: 1, jump: 'jumps' in motion ? (f / 30) % JUMP : null } as never);
      // A jump is over in a second: it is looked at more often.
      if (f % ('jumps' in motion ? 4 : 15)) continue;
      rig.root.updateMatrixWorld(true);
      const move = rig.skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(b.matrixWorld, rig.skeleton.boneInverses[i]));
      for (const e of ends) out = Math.max(out, v.copy(e.at).applyMatrix4(move[e.bone]).distanceTo(ball.center) + e.r);
      for (let i = 0; i < p.count; i += 5) {
        at.set(0, 0, 0);
        for (let k = 0; k < 4; k++) if (sw.getComponent(i, k)) at.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(move[si.getComponent(i, k)]), sw.getComponent(i, k));
        out = Math.max(out, at.distanceTo(ball.center));
      }
    }
    expect(out).toBeLessThan(ball.radius);
  }, SLOW);
});

describe('a guest from across the room', () => {
  it('has far fewer triangles, and bends as the full one does', async () => {
    await lighterReady;
    const spec = CAST[0](), rig = new Rig(spec.bones), built = buildCharacter(spec, rig, 0.03), animator = new Animator(rig, spec, still);
    const sizes = [[built.skin, built.far.skin], [built.fur, built.far.fur], ...built.garments.map((g, i) => [g, built.far.garments[i]] as const)] as const;
    const before = sizes.reduce((n, [g]) => n + g.index!.count, 0), after = sizes.reduce((n, [, f]) => n + f.length, 0);
    expect(after).toBeLessThan(before * 0.5);
    for (let f = 0; f < 90; f++) animator.update(1 / 30, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: true, seat: { y: 0.45 }, talking: 0 } as never);
    rig.root.updateMatrixWorld(true);
    const jacket = built.garments[0], light = built.far.garments[0], move = rig.skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(b.matrixWorld, rig.skeleton.boneInverses[i]));
    const p = jacket.getAttribute('position'), si = jacket.getAttribute('skinIndex'), sw = jacket.getAttribute('skinWeight'), v = new Vector3();
    const posed = Array.from({ length: p.count }, (_, i) => { const at = new Vector3(); for (let k = 0; k < 4; k++) if (sw.getComponent(i, k)) at.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(move[si.getComponent(i, k)]), sw.getComponent(i, k)); return at; });
    // Seated, no point of the full jacket is far from the light one's surface.
    const tri = new Triangle(), on = new Vector3();
    // A ball round each triangle, so that only those that could be the nearest are measured.
    const balls = Array.from({ length: light.length / 3 }, (_, t) => { const c = [0, 1, 2].map((k) => posed[light[t * 3 + k]]), at = new Vector3().add(c[0]).add(c[1]).add(c[2]).divideScalar(3); return { at, r: Math.max(...c.map((q) => q.distanceTo(at))) }; });
    const off: number[] = [];
    for (let i = 0; i < p.count; i += 31) {
      let near = 9;
      for (let t = 0; t < light.length; t += 3) { const ball = balls[t / 3]; if (ball.at.distanceTo(posed[i]) - ball.r >= near) continue; tri.set(posed[light[t]], posed[light[t + 1]], posed[light[t + 2]]); near = Math.min(near, tri.closestPointToPoint(posed[i], on).distanceTo(posed[i])); }
      off.push(near);
    }
    off.sort((a, b) => a - b);
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.002);
    expect(off[off.length - 1]).toBeLessThan(0.01);
  }, SLOW);
});
