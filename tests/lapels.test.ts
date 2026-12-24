import { Ray, Triangle, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';
import { quality } from '../src/render/quality';

interface Tri { p: [Vector3, Vector3, Vector3]; n: Vector3 }
function triangles(g: BufferGeometry): Tri[] {
  const at = (i: number): Vector3 => new Vector3().fromBufferAttribute(g.getAttribute('position'), g.index!.getX(i));
  return Array.from({ length: g.index!.count / 3 }, (_, t): Tri => { const p: Tri['p'] = [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)]; return { p, n: new Triangle(...p).getNormal(new Vector3()) }; });
}
const CELL = 0.03;
/** Triangles by the cube of space they are in, so that a spot is only held against those round it. */
function near(list: Tri[]): (c: Vector3) => Set<Tri> {
  const cubes = new Map<string, Tri[]>(), key = (x: number, y: number, z: number): string => `${x},${y},${z}`, k = (v: number): number => Math.floor(v / CELL);
  for (const t of list) for (const v of t.p) { const id = key(k(v.x), k(v.y), k(v.z)), l = cubes.get(id); if (l) l.push(t); else cubes.set(id, [t]); }
  return (c) => { const out = new Set<Tri>(); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const t of cubes.get(key(k(c.x) + x, k(c.y) + y, k(c.z) + z)) ?? []) out.add(t); return out; };
}

describe.each(CAST.map((make) => make()).filter((s) => s.wear.jacket?.lapels === 'shawl'))('the shawl collar of the $name', (spec) => {
  it('lies on the coat, with neither that nor a sleeve showing through it', () => {
    // Coat and facing each in a colour of their own, to tell them from anything else made of the same cloth.
    const j = spec.wear.jacket!, facing = { ...j.facing, color: 1 }, cloth = { ...j.cloth, color: 2 }, rig = new Rig(spec.bones);
    const { meshes } = dressUp(measure(spec, rig), { ...spec.wear, jacket: { ...j, facing, cloth } }, quality.bodyCell * 0.55);
    const made = (color: number): Tri[] => meshes.filter((m) => m.fabric.color === color).flatMap((m) => triangles(m.geometry));
    const leaf = made(1), leaves = near(leaf), coat = near(made(2)), chest = rig.rest('chest').y;
    const ray = new Ray(), hit = new Vector3(), c = new Vector3(), out = new Vector3();
    let worst = 0;
    for (const t of leaf) for (const [a, b] of [[0.34, 0.33], [0.9, 0.05], [0.05, 0.9], [0.05, 0.05], [0.48, 0.48], [0.04, 0.48], [0.48, 0.04]]) {
      c.set(0, 0, 0).addScaledVector(t.p[0], a).addScaledVector(t.p[1], b).addScaledVector(t.p[2], 1 - a - b);
      // At the button the two fronts cross, one over the other.
      if (Math.abs(c.x) < 0.02) continue;
      if (t.n.dot(out.set(c.x, c.y - chest, c.z)) <= 0.3 * out.length()) continue;
      ray.set(c, t.n);
      const far = (list: Set<Tri>): number => { let d = 0; for (const k of list) if (k !== t && k.n.dot(t.n) > 0.6 && ray.intersectTriangle(...k.p, false, hit)) { const x = hit.distanceTo(c); if (x > 1e-5 && x < 0.012) d = Math.max(d, x); } return d; };
      const d = far(coat(c));
      if (d > 0.0002 && far(leaves(c)) < d) worst = Math.max(worst, d);
    }
    expect(worst).toBeLessThan(0.001);
  });
});
