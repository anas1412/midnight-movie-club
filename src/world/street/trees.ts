import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { seeded } from '../../core/math';

/**
 * A plane tree in December, bare to the last twig: a trunk that forks, and each limb forking again.
 * Origin at its foot, about `height` metres tall. Every branch is a tapering tube, fewer-sided the thinner it is.
 * A branch stops short of anywhere that is `cut`.
 */
export function bareTree(seed: number, height: number, cut: (p: Vector3) => boolean = () => false): BufferGeometry {
  const r = seeded(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const side = new Vector3(), up = new Vector3(), n = new Vector3();
  const tube = (a: Vector3, b: Vector3, ra: number, rb: number, sides: number): void => {
    const dir = b.clone().sub(a).normalize();
    side.set(dir.y, -dir.x, 0.13).cross(dir).normalize();
    up.crossVectors(dir, side);
    const ring = (at: Vector3, radius: number, i: number): [Vector3, Vector3] => {
      const t = (i / sides) * Math.PI * 2;
      n.copy(side).multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
      return [at.clone().addScaledVector(n, radius), n.clone()];
    };
    for (let i = 0; i < sides; i++) {
      const p = [ring(a, ra, i), ring(a, ra, i + 1), ring(b, rb, i + 1), ring(b, rb, i)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k][0].toArray()); nor.push(...p[k][1].toArray()); uv.push(i / sides, k > 1 ? 1 : 0); }
    }
  };
  const grow = (from: Vector3, dir: Vector3, length: number, radius: number, depth: number): void => {
    const steps = depth < 2 ? 3 : 2, sides = depth === 0 ? 9 : depth < 3 ? 6 : 3;
    let at = from, rad = radius;
    const way = dir.clone();
    for (let i = 0; i < steps; i++) {
      // Each stretch bends a little, and reaches for the light.
      way.x += (r() - 0.5) * 0.22; way.z += (r() - 0.5) * 0.22; way.y += depth > 1 ? 0.07 : 0;
      way.normalize();
      const to = at.clone().addScaledVector(way, length / steps), next = rad * (depth === 0 ? 0.88 : 0.82);
      if (cut(to)) return;
      tube(at, to, rad, next, sides);
      at = to; rad = next;
      if (depth > 0 && depth < 5 && i < steps - 1 && r() < 0.75) grow(at, turn(way, 0.7 + r() * 0.4), length * 0.55, rad * 0.5, depth + 2);
    }
    if (depth >= 6) return;
    const forks = depth === 0 ? 4 : r() < 0.4 ? 3 : 2;
    for (let i = 0; i < forks; i++) grow(at, turn(way, (depth === 0 ? 0.45 : 0.3) + r() * 0.35, depth === 0 ? (i / forks) * 6.283 + r() : undefined), length * (0.68 + r() * 0.16), rad * (0.62 + r() * 0.14), depth + 1);
  };
  /** `dir` leaned over by `angle`, to a side taken at random unless told. */
  const turn = (dir: Vector3, angle: number, about = r() * 6.283): Vector3 => {
    const a = new Vector3(0.3, 0.2, 1).cross(dir).normalize().applyAxisAngle(dir, about);
    return dir.clone().applyAxisAngle(a, angle).normalize();
  };
  grow(new Vector3(0, -0.1, 0), new Vector3(0, 1, 0), height * 0.3, height * 0.021, 0);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}
