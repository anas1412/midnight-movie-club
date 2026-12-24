import { MeshBasicMaterial, Quaternion, Triangle, Vector3, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { buildCharacter } from '../src/characters/body';
import { CAST } from '../src/characters/cast';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import { bendTail, layTail, measureTail, tailPath } from '../src/characters/tail';
import type { Materials } from '../src/render/materials/library';
import { armchair, wingback } from '../src/world/props/chairs';
import { bentwood, stool } from '../src/world/props/bar';
import { pianoStool } from '../src/world/props/piano';
import { futon } from '../src/world/props/futon';

await lighterReady;

/** Furniture is only measured here, so any material will do. */
const plain = new MeshBasicMaterial();
const mats = { wood: () => plain, velvet: () => plain, leather: () => plain, felt: () => plain, brass: plain, iron: plain } as unknown as Materials;

/** The solid pieces of a prop, as triangles in the prop's own space. */
function solids(o: Object3D): Triangle[][] {
  o.updateMatrixWorld(true);
  const out: Triangle[][] = [];
  o.traverse((c) => {
    const m = c as Mesh;
    if (!m.isMesh) return;
    const at = m.geometry.getAttribute('position'), ix = m.geometry.index, n = ix ? ix.count : at.count, tris: Triangle[] = [];
    const v = (i: number): Vector3 => new Vector3().fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
    for (let i = 0; i < n; i += 3) tris.push(new Triangle(v(i), v(i + 1), v(i + 2)));
    out.push(tris);
  });
  return out;
}

/** How far `p` is from the surface of a closed solid: negative inside it. */
function depth(p: Vector3, solid: Triangle[]): number {
  let near = Infinity, angle = 0;
  const q = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (const t of solid) {
    near = Math.min(near, t.closestPointToPoint(p, q).distanceTo(p));
    a.subVectors(t.a, p); b.subVectors(t.b, p); c.subVectors(t.c, p);
    const la = a.length(), lb = b.length(), lc = c.length();
    angle += 2 * Math.atan2(a.dot(q.crossVectors(b, c)), la * lb * lc + a.dot(b) * lc + b.dot(c) * la + c.dot(a) * lb);
  }
  return Math.abs(angle) > Math.PI * 2 ? -near : near;
}

const PROPS = { futon: futon(mats), wingback: wingback(mats), armchair: armchair(mats), stool: stool(mats), 'café chair': bentwood(mats, 1), 'piano stool': pianoStool(mats) };

describe.each(CAST.map((make) => make()).filter((s) => s.tailBones > 1))('the $name, seated', (spec) => {
  const rig = new Rig(spec.bones), built = buildCharacter(spec, rig, 0.03), t = measureTail(spec, [built.skin, ...built.garments])!;

  it.each(Object.entries(PROPS))('keeps its tail out of the %s', (_, prop) => {
    const furniture = solids(prop.object);
    for (const seat of prop.seats) {
      const tail0 = rig.rest('tail0'), base = new Vector3(0, seat.y + spec.seatRise + tail0.y - rig.rest('thighL').y, tail0.z);
      const joints = layTail(tailPath(base, seat, t), t.lengths, Array.from({ length: t.lengths.length + 1 }, () => new Vector3()));
      const p = new Vector3();
      // From past the hip on: where it leaves the body it is pressed into the seat's soft back.
      for (let i = 1; i < joints.length - 1; i++) for (const f of [0, 0.5, 1]) {
        p.lerpVectors(joints[i], joints[i + 1], f);
        p.x += seat.x; p.z += seat.z;
        const clear = Math.min(...furniture.map((s) => depth(p, s)));
        expect(clear, `stretch ${i} at ${p.toArray().map((x) => x.toFixed(2)).join(', ')}, ${t.thick.toFixed(3)} thick`).toBeGreaterThan(t.tip * 0.6);
      }
    }
  });

  it('keeps its bones the length they are', () => {
    const joints = layTail(tailPath(new Vector3(0, 0.7, -0.1), PROPS.futon.seats[0], t), t.lengths, Array.from({ length: t.lengths.length + 1 }, () => new Vector3()));
    const turns = t.rest.map(() => new Quaternion()), lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.14);
    bendTail(joints, t.rest, lean, turns);
    const at = joints[0].clone(), world = lean.clone();
    t.lengths.forEach((len, i) => {
      world.multiply(turns[i]);
      at.add(t.rest[i].clone().multiplyScalar(len).applyQuaternion(world));
      expect(at.distanceTo(joints[i + 1])).toBeLessThan(1e-5);
    });
  });
});
