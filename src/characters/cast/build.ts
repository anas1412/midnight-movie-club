import { CylinderGeometry, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Rig } from '../rig';
import { capsule, type Prim, type V3 } from '../sdf';
import type { BoneSpec } from '../spec';

/** Arms are modelled held out, this far below level, and lowered by the animator. */
export const ARM_DROP = (20 * Math.PI) / 180;

/** A point `d` metres along an arm from `from`, on the given side. */
export const along = (from: V3, side: number, d: number): V3 => [from[0] + side * Math.cos(ARM_DROP) * d, from[1] - Math.sin(ARM_DROP) * d, from[2]];
export const mirror = (p: V3, side: number): V3 => [p[0] * side, p[1], p[2]];

/** The joint positions that define a guest's proportions. */
export interface Build {
  hips: number; spine: number; chest: number; neck: number; head: V3;
  shoulder: V3; upperArm: number; foreArm: number;
  hipX: number; hipY: number; kneeY: number; ankleY: number;
  /** Base of the left ear, for guests that have ears. */
  ear?: V3;
  /** Tail joints from the base to the tip. */
  tail: V3[];
  /** Wears a skirt: its back hangs on bones of its own, one behind each leg, with a joint level with the knee. */
  skirt?: boolean;
}

/** The bones a skirt or a long coat hangs on: one between the legs, and to each side its back, hem and front. */
export function skirtBones(x: number, hip: number, knee: number): BoneSpec[] {
  return [{ name: 'between', parent: 'hips', pos: [0, hip, 0] }, ...([['L', x], ['R', -x]] as const).flatMap(([s, at]): BoneSpec[] => [
    { name: `skirt${s}`, parent: 'hips', pos: [at, hip, 0] }, { name: `hem${s}`, parent: `skirt${s}`, pos: [at, knee, 0] },
    { name: `lap${s}`, parent: `thigh${s}`, pos: [at, hip, 0] }, { name: `drape${s}`, parent: `shin${s}`, pos: [at, knee, 0] },
  ])];
}

/** The standard two-legged skeleton, sized by `b`. */
export function bipedBones(b: Build): BoneSpec[] {
  const list: BoneSpec[] = [
    { name: 'root', parent: null, pos: [0, 0, 0] },
    { name: 'hips', parent: 'root', pos: [0, b.hips, 0] },
    { name: 'spine', parent: 'hips', pos: [0, b.spine, 0] },
    { name: 'chest', parent: 'spine', pos: [0, b.chest, 0] },
    { name: 'neck', parent: 'chest', pos: [0, b.neck, 0] },
    { name: 'head', parent: 'neck', pos: b.head },
  ];
  for (const [s, side] of [['L', 1], ['R', -1]] as const) {
    const sh = mirror(b.shoulder, side), elbow = along(sh, side, b.upperArm), wrist = along(elbow, side, b.foreArm);
    if (b.ear) list.push({ name: `ear${s}`, parent: 'head', pos: mirror(b.ear, side) });
    list.push(
      { name: `arm${s}`, parent: 'chest', pos: sh },
      { name: `fore${s}`, parent: `arm${s}`, pos: elbow },
      { name: `hand${s}`, parent: `fore${s}`, pos: wrist },
      { name: `thigh${s}`, parent: 'hips', pos: [side * b.hipX, b.hipY, 0] },
      { name: `shin${s}`, parent: `thigh${s}`, pos: [side * b.hipX, b.kneeY, 0] },
      { name: `foot${s}`, parent: `shin${s}`, pos: [side * b.hipX, b.ankleY, 0] },
    );
  }
  if (b.skirt) list.push(...skirtBones(b.hipX, b.hipY, b.kneeY));
  for (let i = 0; i < b.tail.length - 1; i++) list.push({ name: `tail${i}`, parent: i ? `tail${i - 1}` : 'hips', pos: b.tail[i] });
  return list;
}

/** A rounded mass of the torso or head: centre and radii. */
export interface Part { c: V3; r: V3 }

/** How a guest's arms and legs are shaped and coloured. */
export interface LimbLook {
  color: number;
  /** Radii at the shoulder, elbow and wrist. */
  arm: [number, number, number];
  /** Radii at the hip, knee and ankle. */
  leg: [number, number, number];
  fur: number;
}

const SIDES = [['L', 1], ['R', -1]] as const;

/** Arms and legs, without their hands and feet (paws.ts). */
export function limbs(b: Build, l: LimbLook): Prim[] {
  const p: Prim[] = [];
  for (const [s, side] of SIDES) {
    const sh = mirror(b.shoulder, side), elbow = along(sh, side, b.upperArm), wrist = along(elbow, side, b.foreArm);
    const x = side * b.hipX;
    p.push(
      capsule(`arm${s}`, `arm${s}`, sh, elbow, l.arm[0], l.arm[1], { color: l.color, fur: l.fur, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, l.arm[1], l.arm[2], { color: l.color, fur: l.fur * 0.9, k: 0.03 }),
      capsule(`thigh${s}`, `thigh${s}`, [x, b.hipY, 0], [x, b.kneeY, 0], l.leg[0], l.leg[1], { color: l.color, fur: l.fur, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [x, b.kneeY, 0], [x, b.ankleY, 0], l.leg[1], l.leg[2], { color: l.color, fur: l.fur * 0.85, k: 0.03 }),
    );
  }
  return p;
}

/** A glossy nose on the head. */
export function nose(rig: Rig, at: V3, radius: number, color: number, squash: V3 = [1.15, 0.85, 0.9]): void {
  const h = rig.rest('head');
  const m = add(rig.bone('head'), new SphereGeometry(radius, 16, 12), new MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.8, envMapIntensity: 5 }), { x: at[0], y: at[1] - h.y, z: at[2] - h.z });
  m.scale.set(...squash);
}

/** Three whiskers a side, fanned out from `at` (given for the left side). */
export function whiskers(rig: Rig, at: V3, length: number, color = 0xe9e1d0): void {
  const h = rig.rest('head'), hair = new MeshStandardMaterial({ color, roughness: 0.6 });
  const geo = new CylinderGeometry(0.0016, 0.0006, length, 5);
  for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
    add(rig.bone('head'), geo, hair, { x: side * (at[0] + length * 0.45), y: at[1] - h.y + (i - 1) * 0.012, z: at[2] - h.z - i * 0.004, rz: side * (-Math.PI / 2 + (i - 1) * 0.22), ry: side * -0.25, cast: false });
  }
}
