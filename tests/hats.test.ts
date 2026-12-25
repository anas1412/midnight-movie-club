import { Mesh, MeshPhysicalMaterial, Raycaster, Vector3, type Group } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Rig } from '../src/characters/rig';
import { fieldAt } from '../src/characters/sdf';
import type { CharacterSpec } from '../src/characters/spec';
import type { Materials } from '../src/render/materials/library';

const plain = new MeshPhysicalMaterial(), mats = new Proxy({}, { get: (_, k) => (/^(straw|brass|gold|wood)/.test(String(k)) ? plain : () => plain) }) as Materials;
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How long the coat is at a point of the skin, as body.ts and fur.ts grow it. The number of layers it is drawn in does not change that. */
function coat(spec: CharacterSpec, p: Vector3): number {
  let fur = 0, all = 0;
  for (const q of spec.body) { const w = (q.carve ? 40 : q.paint ? 6 : 1) / (Math.max(q.dist(p.x, p.y, p.z), 0) + 0.008) ** 4; fur += q.fur * w; all += w; }
  return (fur / all) * (spec.furMask ? ease(0, 0.015, spec.furMask(p.x, p.y, p.z)) : 1) * spec.furLength;
}

/** Up and down a hat at angle `a` (from the wearer's left, by the front) and `r` out from its middle: heights over the hat's origin along its own upright. */
interface Column { /** Every surface of the hat there, from the top. */ hat: number[]; /** The top of the head, brows and shut or open lids. */ head: number; /** And of the hair on it. */ hair: number }

function look(spec: CharacterSpec): { hat: Group; at(a: number, r: number, ears?: boolean): Column; into(p: Vector3): number } {
  const rig = new Rig(spec.bones);
  spec.dress!(rig, mats);
  rig.root.updateMatrixWorld(true);
  const groups = rig.bone('head').children.filter((c): c is Group => (c as Group).isGroup && c.children.some((m) => (m as Mesh).isMesh));
  // The hat is what stands highest of all that is fixed to the head.
  const hat = groups.sort((p, q) => q.position.y - p.position.y)[0];
  hat.traverse((m) => { if ((m as Mesh).isMesh) (m as Mesh).material = new MeshPhysicalMaterial({ side: 2 }); });
  const parts = (ears: boolean): { prims: CharacterSpec['body'] } => ({ prims: spec.body.filter((p) => !p.paint && (p.bone === 'head' || (ears && /^ear/.test(p.bone)))) });
  const both = parts(true), bare = parts(false), up = new Vector3(0, 1, 0).transformDirection(hat.matrixWorld), ray = new Raycaster();
  const solid = (p: Vector3, ears: boolean): number => Math.min(fieldAt(ears ? both : bare, p.x, p.y, p.z), ...spec.eyes.map((e) => Math.hypot(p.x - e.pos[0], p.y - e.pos[1], p.z - e.pos[2]) - e.radius * 1.1));
  return {
    hat,
    into: (p) => -fieldAt({ prims: both.prims.filter((q) => q.bone !== 'head') }, p.x, p.y, p.z),
    at(a, r, ears = false) {
      const foot = hat.localToWorld(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), p = new Vector3();
      ray.set(p.copy(foot).addScaledVector(up, 0.3), up.clone().negate());
      const hits = ray.intersectObject(hat, true).map((h) => 0.3 - h.distance);
      let head = 0.1;
      while (head > -0.1 && solid(p.copy(foot).addScaledVector(up, head), ears) > 0) head -= 0.0005;
      if (head <= -0.1) return { hat: hits, head: -1, hair: -1 };
      // The way the skin faces, and the hair along it, hanging a little (fur.ts).
      const f = ears ? both : bare, e = 1e-4, n = new Vector3(fieldAt(f, p.x + e, p.y, p.z) - fieldAt(f, p.x - e, p.y, p.z), fieldAt(f, p.x, p.y + e, p.z) - fieldAt(f, p.x, p.y - e, p.z), fieldAt(f, p.x, p.y, p.z + e) - fieldAt(f, p.x, p.y, p.z - e)).normalize();
      return { hat: hits, head, hair: head + coat(spec, p) * Math.max(0, n.dot(up) - 0.45 * up.y) };
    },
  };
}

const ROUND = Array.from({ length: 48 }, (_, i) => ((i + 0.3) / 48) * Math.PI * 2);

/** A fedora is longer than it is wide: a place `out` from its crown, as an angle and a distance from its middle. */
const from = (CROWN: { x: number; z: number }, a: number, out: number): [number, number] => { const x = Math.cos(a) * (CROWN.x + out), z = Math.sin(a) * (CROWN.z + out); return [Math.atan2(z, x), Math.hypot(x, z)]; };

describe.each([['Fox', { x: 0.075, z: 0.088 }], ['Dragon', { x: 0.104, z: 0.125 }]] as const)("the %s's fedora", (name, CROWN) => {
  const spec = CAST.map((make) => make()).find((s) => s.name === name)!, { hat, at, into } = look(spec);

  it('lies on the brow: no skin, lid, ear or hair is as high as the underside of the brim, anywhere round it', () => {
    let skin = Infinity, hair = Infinity;
    for (const a of ROUND) for (const out of [0.004, 0.009, 0.014, 0.019, 0.024]) {
      const c = at(...from(CROWN, a, out), true), under = c.hat[c.hat.length - 1];
      skin = Math.min(skin, under - c.head); hair = Math.min(hair, under - c.hair);
    }
    expect(skin).toBeGreaterThan(0.0005);
    expect(hair).toBeGreaterThan(0);
  });

  it('sits down on the head: its sweatband reaches the skin all the way round, so no light shows under it', () => {
    // The lower edge of the sweatband, every point of it, is inside the head: at each angle, what hangs lowest within the crown.
    const p = new Vector3(), edge = new Map<number, { a: number; r: number; y: number }>();
    hat.traverse((m) => {
      const pos = (m as Mesh).geometry?.getAttribute('position');
      for (let i = 0; pos && i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrix);
        const a = Math.atan2(p.z, p.x), key = Math.round((a / Math.PI) * 18), was = edge.get(key);
        if (Math.hypot(p.x / CROWN.x, p.z / CROWN.z) < 1 && (!was || p.y < was.y)) edge.set(key, { a, r: Math.hypot(p.x, p.z), y: p.y });
      }
    });
    const seen = edge.size;
    for (const { a, r, y } of edge.values()) expect(at(a, r).head, `${Math.round((a * 180) / Math.PI)} degrees`).toBeGreaterThan(y);
    expect(seen).toBeGreaterThan(30);
  });

  it('does not float behind: where the crown meets the brim, the head is close under it', () => {
    for (const deg of [-130, -110, -90, -70, -50]) {
      const c = at(...from(CROWN, (deg * Math.PI) / 180, -0.006), true), brim = at(...from(CROWN, (deg * Math.PI) / 180, 0.006), true).hat.at(-1)!;
      expect(brim - c.head, `${deg} degrees`).toBeLessThan(0.022);
    }
  });

  it('stands clear of the ears', () => {
    let deep = -Infinity;
    const p = new Vector3();
    hat.traverse((m) => {
      const pos = (m as Mesh).geometry?.getAttribute('position');
      for (let i = 0; pos && i < pos.count; i++) if (p.fromBufferAttribute(pos, i).applyMatrix4(m.matrix).y > 0) deep = Math.max(deep, into(hat.localToWorld(p)));
    });
    expect(deep).toBeLessThan(-0.001);
  });
});

it("leaves the Dragon's horns room: they come out from under the brim, and nothing of the hat is inside them", () => {
  const spec = CAST.map((make) => make()).find((s) => s.name === 'Dragon')!, rig = new Rig(spec.bones);
  spec.dress!(rig, mats);
  rig.root.updateMatrixWorld(true);
  const head = rig.bone('head'), hat = head.children.find((c) => (c as Group).isGroup)!, horns = head.children.filter((c) => ((c as Mesh).geometry as { type?: string } | undefined)?.type === 'TubeGeometry').sort((p, q) => size(q as Mesh) - size(p as Mesh)).slice(0, 2) as Mesh[];
  expect(horns).toHaveLength(2);
  const p = new Vector3(), q = new Vector3();
  let near = Infinity;
  // Rings of the horn's skin, and the felt's points nearest them.
  const felt: Vector3[] = [];
  hat.traverse((m) => { const pos = (m as Mesh).geometry?.getAttribute('position'); for (let i = 0; pos && i < pos.count; i++) if (p.fromBufferAttribute(pos, i).y > -0.001) felt.push(p.clone().applyMatrix4(m.matrixWorld)); });
  for (const horn of horns) {
    const pos = horn.geometry.getAttribute('position'), round = 13;
    for (let i = 0; i + round <= pos.count; i += round) {
      const c = new Vector3();
      for (let k = 0; k < round - 1; k++) c.add(p.fromBufferAttribute(pos, i + k));
      c.divideScalar(round - 1);
      const r = p.fromBufferAttribute(pos, i).distanceTo(c);
      c.applyMatrix4(horn.matrixWorld);
      for (const f of felt) near = Math.min(near, q.copy(f).distanceTo(c) - r);
    }
  }
  expect(near).toBeGreaterThan(0);
});

const size = (m: Mesh): number => { m.geometry.computeBoundingSphere(); return m.geometry.boundingSphere!.radius; };
