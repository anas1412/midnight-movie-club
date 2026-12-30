import { Quaternion, Vector3 } from 'three';
import type { Grasp } from './grasp';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

export interface Arm {
  upper: Vector3; fore: Vector3; fingers: Vector3; palm: Vector3;
  grasp?: Grasp | null;
  share?: number;
}
export interface Gesture {
  uses: [boolean, boolean];
  arms: [Arm, Arm];
  spine: Vector3; head: Vector3;
  shut: number; ears: number; wag: number; wings: number;
  chest: Vector3;
  body: Stance | null;
}

export interface Step { x: number; y: number; z: number; pitch: number; turn: number }
export interface Stance {
  x: number; y: number; z: number;
  pitch: number; yaw: number; roll: number;
  feet: [Step, Step];
  turn: number;
}

export interface Reach {
  shoulder: Vector3; upper: number; fore: number;
  palm: number; thick: number;
  half: number;
  front(y: number): number;
  side(y: number): number;
  back(y: number): number;
  belly: number; hips: number;
  leg: number; hip: number;
}

const { abs, max, min, sqrt } = Math;
const CLOTH = 0.03;

export const radiusOf = (rig: Rig): number => min(0.36, max(0.2, rig.rest('armL').x * 1.42));
export function leanFor(r: Reach, rig: Rig, spots: readonly (readonly [side: number, at: Vector3])[]): number {
  const long = (r.upper + r.fore + r.palm) * 0.95, up = rig.rest('chest').y - rig.rest('spine').y, p = new Vector3();
  for (let a = 0; a < 0.5; a += 0.01) if (spots.every(([side, at]) => bent(p.copy(at), a, up).distanceTo(out.copy(r.shoulder).setX(r.shoulder.x * side)) <= long)) return a;
  return 0.5;
}
export function bent(p: Vector3, a: number, up: number): Vector3 { const y = p.y + up, z = p.z, c = Math.cos(a), s = Math.sin(a); return p.set(p.x, y * c + z * s - up, z * c - y * s); }
export function reachOf(spec: CharacterSpec, rig: Rig): Reach {
  const chest = rig.rest('chest'), shoulder = rig.rest('armL').clone().sub(chest), elbow = rig.rest('foreL'), wrist = rig.rest('handL');
  const palm = spec.paws.glove.find((p) => p.name === 'palmL')!, half = (palm.max[2] - palm.min[2]) / 2 / 0.92;
  const torso = spec.body.filter((p) => !p.paint && !p.carve && ['hips', 'spine', 'chest'].includes(p.bone));
  const thighs = spec.body.filter((p) => !p.paint && /^thigh/.test(p.bone));
  const skin = (y: number, x: number, z: number, solid = torso): number => {
    let d = 0.5;
    while (d > 0 && !solid.some((p) => p.dist(x * d, y + chest.y, z * d) <= 0)) d -= 0.005;
    return d + CLOTH + spec.furLength * 0.5;
  };
  const kept = (out: (y: number) => number): ((y: number) => number) => {
    const heights = new Map<number, number>();
    return (y) => { const k = Math.round(y * 100); let d = heights.get(k); if (d === undefined) heights.set(k, (d = out(y))); return d; };
  };
  return {
    shoulder, upper: rig.rest('armL').distanceTo(elbow), fore: elbow.distanceTo(wrist), palm: half * 1.12, thick: half * 0.64, half,
    front: kept((y) => skin(y, 0, 1) - chest.z), side: kept((y) => skin(y, 1, 0, [...torso, ...thighs]) + 0.012), back: kept((y) => skin(y, 0, -1) + chest.z),
    belly: (rig.rest('spine').y * 0.75 + chest.y * 0.25) - chest.y, hips: rig.rest('hips').y - chest.y, leg: spec.legs.thigh + spec.legs.shin, hip: spec.legs.hipWidth,
  };
}

export const arm = (): Arm => ({ upper: new Vector3(), fore: new Vector3(), fingers: new Vector3(), palm: new Vector3() });
const wrist = new Vector3(), way = new Vector3(), out = new Vector3();

export function put(a: Arm, r: Reach, side: number, at: Vector3, pole: Vector3): void {
  wrist.copy(at).addScaledVector(a.fingers, -r.palm);
  way.copy(wrist).sub(out.copy(r.shoulder).setX(r.shoulder.x * side));
  const d = min(max(way.length(), abs(r.upper - r.fore) + 0.01), r.upper + r.fore - 0.002);
  way.normalize();
  const c = max(-1, min(1, (r.upper ** 2 + d * d - r.fore ** 2) / (2 * r.upper * d)));
  out.copy(pole).addScaledVector(way, -pole.dot(way)).normalize();
  a.upper.copy(way).multiplyScalar(c).addScaledVector(out, sqrt(1 - c * c));
  a.fore.copy(way).multiplyScalar(d).addScaledVector(a.upper, -r.upper).normalize();
}

export const WRIST = 0.6;
const along = new Quaternion(), across = new Vector3(), spot = new Vector3();
export function bring(a: Arm, r: Reach, side: number, middle: (a: Arm, to: Vector3) => Vector3, pole: Vector3): void {
  put(a, r, side, middle(a, spot), pole);
  for (let i = 0; i < 16; i++) {
    const over = a.fingers.angleTo(a.fore) - WRIST;
    if (over < 0.004) return;
    along.setFromAxisAngle(across.crossVectors(a.fingers, a.fore).normalize(), over);
    a.fingers.applyQuaternion(along); a.palm.applyQuaternion(along);
    put(a, r, side, middle(a, spot), pole);
  }
}

export const nothing = (): Gesture => ({ uses: [true, true], arms: [arm(), arm()], spine: new Vector3(), head: new Vector3(), chest: new Vector3(), shut: 0, ears: 0, wag: 0, wings: 0, body: null });
