import { BufferGeometry, ConeGeometry, Mesh, MeshPhysicalMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Hand } from '../grasp';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import { ARM_DROP, along, mirror, type Build } from './build';

export interface Claw { bone: string; at: V3; dir: V3; curl: V3; r: number; len: number }
export interface Paws {
  prims: Prim[]; claws: Claw[];
  horn: number;
  glove: Prim[];
  grip: Hand;
  quill?: number;
}

type Limbs = Pick<Build, 'shoulder' | 'upperArm' | 'foreArm' | 'hipX' | 'ankleY'>;
const SIDES = [['L', 1], ['R', -1]] as const;
const { sin, cos, PI, abs } = Math;
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

function hand(b: Limbs, side: number): { u: V3; v: V3; at(x: number, y: number, z: number): V3; way(x: number, y: number, z: number): V3 } {
  const wrist = along(mirror(b.shoulder, side), side, b.upperArm + b.foreArm);
  const u: V3 = [side * cos(ARM_DROP), -sin(ARM_DROP), 0], v: V3 = [side * sin(ARM_DROP), cos(ARM_DROP), 0];
  const way = (x: number, y: number, z: number): V3 => [u[0] * x + v[0] * y, u[1] * x + v[1] * y, z];
  return { u, v, way, at: (x, y, z) => plus(wrist, way(x, y, z)) };
}

export interface PawLook {
  hand: number; foot: number;
  wrist: number; handR: number; footR: number; footLen: number;
  fur: number;
  fingers: number; long: number; thick: number;
  toes: number;
  pad?: number;
  fill?: number;
  claws?: number;
}

export function paws(b: Limbs, l: PawLook, horn = 0): Paws {
  const { prims, claws } = shaped(b, l);
  return { prims, claws, horn, glove: gloved(b, l), grip: gripOf(l) };
}

function digitsOf({ handR: H, long, thick, fingers: n }: Pick<PawLook, 'handR' | 'long' | 'thick' | 'fingers'>): { name: string; from: V3; spread: number; len: number; r: number; bend: [number, number] }[] {
  return [...Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : 1 - (2 * i) / (n - 1);
    return { name: `finger${i}`, from: [H * (1.72 - 0.16 * t * t), 0, t * H * 0.66] as V3, spread: t * 0.13, len: H * long * (1 - 0.13 * abs(t - 0.15) ** 1.5 - (t < -0.9 ? 0.1 : 0)), r: H * thick, bend: [0.2 + 0.07 * i, 0.62 + 0.1 * i] as [number, number] };
  }), { name: 'thumb', from: [H * 0.95, -H * 0.16, H * 0.72], spread: 0.62, len: H * long * 0.86, r: H * thick * 1.08, bend: [0.22, 0.42] }];
}
function gripOf(l: Pick<PawLook, 'handR' | 'long' | 'thick' | 'fingers'>): Hand {
  const all = digitsOf(l).map(({ from, spread, len, r, bend }) => {
    const dir = (a: number): V3 => [cos(a) * cos(spread), -sin(a), cos(a) * sin(spread)], knuckle = plus(from, dir(bend[0]), len * 0.52);
    return { from, knuckle, tip: plus(knuckle, dir(bend[1]), len * 0.44), r };
  });
  return { half: l.handR, fingers: all.slice(0, -1), thumb: all[all.length - 1] };
}

function gloved(b: Limbs, l: Omit<PawLook, 'footR' | 'footLen' | 'toes' | 'foot' | 'hand' | 'fur'>): Prim[] {
  return shaped(b, { ...l, hand: 0, foot: 0, fur: 0, footR: 0.04, footLen: 0.1, toes: 2, wrist: l.wrist + 0.0015, fill: Math.max(l.handR * 0.6, l.wrist * 0.86), thick: l.thick * 1.05, pad: undefined, claws: undefined }).prims.filter((p) => p.bone.startsWith('hand'));
}

function shaped(b: Limbs, l: PawLook): Pick<Paws, 'prims' | 'claws'> {
  const prims: Prim[] = [], claws: Claw[] = [], H = l.handR;
  for (const [s, side] of SIDES) {
    const h = hand(b, side), bone = `hand${s}`, skin = { color: l.hand, fur: l.fur, fine: true }, digit = { color: l.hand, fur: l.fur * 0.4, fine: true };
    prims.push(
      capsule(bone, bone, h.at(-0.004, 0, 0), h.at(H * 0.7, 0, 0), l.wrist, l.fill ?? H * 0.6, { ...skin, k: 0.02 }),
      ellipsoid(`palm${s}`, bone, h.at(H * 1.12, 0, 0), [H * 0.98, H * 0.5, H * 0.92], { ...skin, k: 0.018, axes: [h.u, h.v, [0, 0, 1]] }),
      ellipsoid(`heel${s}`, bone, h.at(H * 0.85, -H * 0.16, H * 0.5), [H * 0.55, H * 0.4, H * 0.42], { ...skin, k: 0.014, axes: [h.u, h.v, [0, 0, 1]] }),
    );
    if (l.pad !== undefined) prims.push(ellipsoid(`pad${s}`, bone, h.at(H * 1.3, -H * 0.42, -H * 0.05), [H * 0.5, H * 0.15, H * 0.58], { color: l.pad, fur: 0, k: 0.004, fine: true, axes: [h.u, h.v, [0, 0, 1]] }));
    const finger = (name: string, from: V3, spread: number, len: number, r: number, bend: [number, number]): void => {
      const joint = name === 'thumb' ? `handThumb${s}` : name === 'finger0' ? `handIndex${s}` : `handGrip${s}`, last = name === 'thumb' ? joint : name === 'finger0' ? `handIndexTip${s}` : `handTips${s}`;
      const dir = (a: number): V3 => h.way(cos(a) * cos(spread), -sin(a), cos(a) * sin(spread));
      const knuckle = plus(from, dir(bend[0]), len * 0.52), tip = plus(knuckle, dir(bend[1]), len * 0.44), end = dir(bend[1] + 0.15), back = dir(bend[1] - PI / 2);
      prims.push(capsule(`${name}a${s}`, bone, from, knuckle, r * 1.02, r, { ...digit, joint, k: 0.006 }), capsule(`${name}b${s}`, bone, knuckle, tip, r, r * 0.92, { ...digit, joint: last, k: 0.004 }));
      if (l.pad !== undefined) prims.push(ellipsoid(`${name}p${s}`, bone, plus(tip, back, -r * 0.5), [r * 0.95, r * 0.6, r * 0.8], { color: l.pad, fur: 0, k: 0.003, fine: true, joint: last, axes: [dir(bend[1]), back, [0, 0, 1]] }));
      if (l.claws) claws.push({ bone: last, at: plus(plus(tip, end, r * 0.62), back, r * 0.3), dir: end, curl: plus([0, 0, 0], back, -1), r: r * 0.42, len: r * l.claws });
    };
    for (const d of digitsOf(l)) finger(d.name, h.at(...d.from), d.spread, d.len, d.r, d.bend);

    const x = side * b.hipX, R = l.footR, L = l.footLen, foot = `foot${s}`, sole = { color: l.foot, fur: l.fur, fine: true }, m = l.toes;
    prims.push(
      capsule(foot, foot, [x, R + 0.002, -0.008], [x, R * 0.74, L * 0.6], R, R * 0.7, { ...sole, k: 0.025 }),
      ellipsoid(`ball${s}`, foot, [x, R * 0.6, L * 0.74], [R * 1.06, R * 0.58, L * 0.3], { ...sole, k: 0.02 }),
    );
    for (let i = 0; i < m; i++) {
      const t = (2 * i) / (m - 1) - 1, r = (R * 1.12) / m * 1.12, yaw = side * t * 0.2, tx = x + side * t * R * 0.8, z = L * 0.98 - 0.16 * L * t * t;
      const tip: V3 = [tx + sin(yaw) * r * 0.9, r * 0.98, z + cos(yaw) * r * 0.9];
      prims.push(capsule(`toe${i}${s}`, foot, [tx, R * 0.62, z - r * 0.7], tip, r * 0.98, r, { color: l.foot, fur: l.fur * 0.4, fine: true, k: 0.005 }));
      if (l.claws) claws.push({ bone: foot, at: [tip[0] + sin(yaw) * r * 0.75, r * 1.15, tip[2] + cos(yaw) * r * 0.75], dir: [sin(yaw), -0.12, cos(yaw)], curl: [0, -1, 0], r: r * 0.36, len: r * l.claws * 0.9 });
    }
  }
  return { prims, claws };
}

export function birdLimbs(b: Limbs, l: { wing: number; tip: number; leg: number; wrist: number; fur: number; owl: boolean; toe: number }, horn: number): Paws {
  const prims: Prim[] = [], claws: Claw[] = [], folded = { wrist: l.wrist, handR: 0.042, fingers: 3, long: 1.5, thick: 0.275 }, fold = gripOf(folded);
  for (const [s, side] of SIDES) {
    const h = hand(b, side), bone = `hand${s}`, feather = { fur: l.fur, fine: true };
    prims.push(
      capsule(bone, bone, h.at(-0.004, 0, 0), h.at(0.03, 0, 0), l.wrist, l.wrist * 0.8, { ...feather, color: l.wing, k: 0.02 }),
      ellipsoid(`palm${s}`, bone, h.at(0.05, 0, 0), [0.055, 0.026, 0.046], { ...feather, color: l.wing, k: 0.016, axes: [h.u, h.v, [0, 0, 1]] }),
      ellipsoid(`alula${s}`, bone, h.at(0.066, -0.004, 0.047), [0.032, 0.009, 0.012], { fur: l.fur * 0.3, fine: true, color: l.wing, k: 0.006, joint: `handThumb${s}`, axes: [h.way(cos(0.6), 0, sin(0.6)), h.v, h.way(-sin(0.6), 0, cos(0.6))] }),
    );
    [0.088, 0.104, 0.1, 0.084].forEach((len, i) => {
      const t = 1 - (2 * i) / 3, yaw = t * 0.17, bend = QUILL - 0.05 * i, half = len / 2 + 0.008;
      const u = h.way(cos(yaw) * cos(bend), sin(bend), sin(yaw) * cos(bend)), z = h.way(-sin(yaw), 0, cos(yaw)), v = h.way(-cos(yaw) * sin(bend), cos(bend), -sin(yaw) * sin(bend));
      const mid = plus(h.at(0.072, 0.003 - 0.003 * i, t * 0.031), u, len / 2);
      prims.push(ellipsoid(`quill${i}${s}`, bone, mid, [half, 0.0075, 0.0145], { fur: l.fur * 0.22, fine: true, color: l.tip, k: 0.004, joint: `${i ? 'handGrip' : 'handIndex'}${s}`, bend: { joint: `${i ? 'handTips' : 'handIndexTip'}${s}`, from: h.at(fold.fingers[1].knuckle[0], 0, 0), way: h.u }, axes: [u, v, z] }));
    });

    const x = side * b.hipX, foot = `foot${s}`, horn = { color: l.leg, fur: 0, fine: true };
    prims.push(capsule(foot, foot, [x, b.ankleY, 0], [x, 0.024, 0.002], 0.027, 0.02, { ...horn, k: 0.014 }));
    const toes: [yaw: number, len: number][] = l.owl ? [[-0.34, 0.92], [0.24, 1], [1.25, 0.82], [PI, 0.55]] : [[-0.52, 0.9], [0, 1.06], [0.52, 0.94], [PI, 0.62]];
    toes.forEach(([a, k], i) => {
      const yaw = side * a, len = l.toe * k, out = (d: number, y: number): V3 => [x + sin(yaw) * d, y, cos(yaw) * d], r = l.owl ? 0.0135 : 0.0115;
      const p0 = out(0.004, 0.02), p1 = out(len * 0.42, 0.0215), p2 = out(len * 0.76, 0.0155), p3 = out(len, 0.0125);
      prims.push(
        capsule(`toe${i}a${s}`, foot, p0, p1, r, r * 0.86, { ...horn, k: 0.007 }), capsule(`toe${i}b${s}`, foot, p1, p2, r * 0.86, r * 0.8, { ...horn, k: 0.003 }), capsule(`toe${i}c${s}`, foot, p2, p3, r * 0.82, r * 0.74, { ...horn, k: 0.003 }),
        ellipsoid(`knuckle${i}a${s}`, foot, p1, [r * 1.14, r * 1.1, r * 1.14], { ...horn, k: 0.003 }), ellipsoid(`knuckle${i}b${s}`, foot, p2, [r * 1.04, r, r * 1.04], { ...horn, k: 0.003 }),
      );
      claws.push({ bone: foot, at: [p3[0] + sin(yaw) * r * 0.5, 0.0145, p3[2] + cos(yaw) * r * 0.5], dir: unit([sin(yaw), 0.1, cos(yaw)]), curl: [0, -1, 0], r: r * 0.52, len: r * 2.3 });
    });
  }
  return { prims, claws, horn, glove: gloved(b, folded), grip: fold, quill: QUILL };
}

const QUILL = -0.14;
const UP = new Vector3(0, 1, 0);

function clawGeometry(r: number, len: number): BufferGeometry {
  const g = new ConeGeometry(r, len, 8, 5);
  g.translate(0, len / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / len; p.setXYZ(i, p.getX(i) * 0.8, p.getY(i) - 0.12 * len * k * k, p.getZ(i) + 0.42 * len * k * k); }
  g.computeVertexNormals();
  return g;
}

export function nails(rig: Rig, claws: Claw[], color: number): void {
  const mat = new MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.5 });
  for (const bone of new Set(claws.map((c) => c.bone))) {
    const rest = rig.rest(bone), parts = claws.filter((c) => c.bone === bone).map((c) => {
      const y = new Vector3(...c.dir).normalize(), g = clawGeometry(c.r, c.len), q = new Quaternion().setFromUnitVectors(UP, y);
      const now = new Vector3(0, 0, 1).applyQuaternion(q), want = new Vector3(...c.curl).addScaledVector(y, -y.dot(new Vector3(...c.curl))).normalize();
      const turn = Math.atan2(new Vector3().crossVectors(now, want).dot(y), now.dot(want));
      g.applyQuaternion(new Quaternion().setFromAxisAngle(y, turn).multiply(q));
      g.translate(c.at[0] - rest.x, c.at[1] - rest.y, c.at[2] - rest.z);
      return g;
    });
    const mesh = new Mesh(mergeGeometries(parts), mat);
    mesh.receiveShadow = true;
    rig.bone(bone).add(mesh);
  }
}
