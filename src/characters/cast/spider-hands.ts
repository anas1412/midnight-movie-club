import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { meshField } from '../mesher';
import { capsule, ellipsoid, fieldAt, type Prim, type V3 } from '../sdf';
import { wire } from './fittings';

const { sin, cos } = Math;

export interface HandPose { curls: [number, number, number][]; splay: number; thumb: [V3, V3] }
export interface GlovedHand { geometry: BufferGeometry; seams: BufferGeometry[]; tips: Vector3[]; thumb: Vector3 }

export const WRIST = 0.0148;
const FINGERS = [{ x: 0.0148, z: 0.047, long: 0.046 }, { x: 0.005, z: 0.0495, long: 0.051 }, { x: -0.005, z: 0.048, long: 0.0475 }, { x: -0.0142, z: 0.044, long: 0.038 }];
const SHARE = [0.44, 0.31, 0.25], R = [0.0062, 0.0056, 0.0049, 0.0031], THUMB: V3 = [0.0125, -0.004, 0.013];

export function glovedHand(pose: HandPose, side: number): GlovedHand {
  const t = -side, at = ([x, y, z]: V3): V3 => [t * x, y, z], prims: Prim[] = [
    capsule('wrist', 'hand', [0, 0, -0.012], [0, 0, 0.012], WRIST * 0.96, 0.0128, { k: 0.014 }),
    ellipsoid('palm', 'hand', [0, 0.0005, 0.029], [0.0195, 0.0088, 0.0245], { k: 0.012 }),
    ellipsoid('ball', 'hand', at([0.0105, -0.0045, 0.02]), [0.0085, 0.0078, 0.0155], { k: 0.01 }),
    ellipsoid('heel', 'hand', at([-0.011, -0.004, 0.02]), [0.0075, 0.007, 0.016], { k: 0.01 }),
  ], tips: Vector3[] = [], knuckles: V3[] = [];
  FINGERS.forEach(({ x, z, long }, i) => {
    let from = at([x, 0.0005 - 0.0011 * ((i - 1.2) ** 2) * 0.5, z - 0.006]), bend = 0;
    knuckles.push(from);
    const yaw = (1.4 - i) * pose.splay * t;
    prims.push(capsule(`root${i}`, 'hand', at([x * 0.7, 0, 0.022]), from, 0.0066, 0.0069, { k: 0.007 }));
    SHARE.forEach((share, j) => {
      bend += pose.curls[i][j];
      const l = long * share, to: V3 = [from[0] + sin(yaw) * cos(bend) * l, from[1] - sin(bend) * l, from[2] + cos(yaw) * cos(bend) * l], slim = i === 3 ? 0.88 : 1;
      prims.push(capsule(`f${i}${j}`, 'hand', from, to, R[j] * slim, R[j + 1] * slim, { k: 0.0022 }));
      from = to;
    });
    tips.push(new Vector3(...from));
  });
  const [joint, tip] = pose.thumb.map(at), base = at(THUMB), mid = joint.map((v, i) => v + (tip[i] - v) * 0.55) as V3;
  prims.push(capsule('t0', 'hand', base, joint, 0.0088, 0.0066, { k: 0.007 }), capsule('t1', 'hand', joint, mid, 0.0066, 0.0058, { k: 0.002 }), capsule('t2', 'hand', mid, tip, 0.0058, 0.0036, { k: 0.002 }));
  const m = meshField({ prims }, 0.0032), geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(m.positions, 3)); geometry.setAttribute('normal', new BufferAttribute(m.normals, 3)); geometry.setIndex(new BufferAttribute(m.indices, 1));
  const above = (x: number, z: number): V3 => { let y = 0.02; while (y > -0.004 && fieldAt({ prims }, x, y, z) > 0) y -= 0.0004; return [x, y + 0.0001, z]; };
  const seams = [0, 1, 2].map((i) => { const x = (knuckles[i][0] + knuckles[i + 1][0]) / 2; return wire([0, 1, 2, 3, 4].map((k) => above(x * (0.62 + 0.09 * k), 0.012 + k * 0.0058)), 0.0007, 10); });
  return { geometry, seams, tips, thumb: new Vector3(...tip) };
}

const flat = (a: number, b: number, c: number, more = 0): HandPose['curls'] => [0, 1, 2, 3].map((i) => [a + more * i, b + more * i, c]);
export const POSES = {
  coin: { curls: [[0.36, 0.62, 0.4], [0.08, 0.34, 0.26], [-0.03, 0.25, 0.2], [-0.14, 0.18, 0.14]], splay: 0.17, thumb: [[0.0295, -0.0105, 0.0225], [0.0405, -0.0215, 0.035]] },
  loupe: { curls: [[0.95, 1.2, 0.6], [1.12, 1.25, 0.7], [1.15, 1.25, 0.7], [0.95, 1.1, 0.6]], splay: 0.02, thumb: [[0.024, -0.012, 0.031], [0.0235, -0.0165, 0.0535]] },
  chain: { curls: [[0.62, 0.8, 0.35], [0.5, 0.66, 0.3], [0.28, 0.45, 0.25], [0.1, 0.32, 0.2]], splay: 0.09, thumb: [[0.022, -0.017, 0.032], [0.0165, -0.034, 0.054]] },
  pearls: { curls: [[0.12, 0.34, 0.25], [0.22, 0.4, 0.28], [0.3, 0.44, 0.28], [0.22, 0.36, 0.25]], splay: 0.1, thumb: [[0.027, -0.012, 0.028], [0.031, -0.02, 0.05]] },
  laid: { curls: flat(0.2, 0.22, 0.12, 0.015), splay: 0.11, thumb: [[0.0275, -0.008, 0.028], [0.034, -0.0125, 0.047]] },
  poised: { curls: flat(0.34, 0.42, 0.22, 0.03), splay: 0.12, thumb: [[0.027, -0.012, 0.028], [0.03, -0.024, 0.048]] },
} satisfies Record<string, HandPose>;
