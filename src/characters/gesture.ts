import { Quaternion, Vector3 } from 'three';
import type { Grasp } from './grasp';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

// What a guest's body has to work with, and what an emote or a dance makes of it (emotes.ts, dances.ts).

/** An arm's pose in the chest's own space: which way each of its parts points, and the palm faces. */
export interface Arm {
  upper: Vector3; fore: Vector3; fingers: Vector3; palm: Vector3;
  /** What its hand is closed round; left out for an open hand. */
  grasp?: Grasp | null;
  /** How much of this arm's pose shows, where that is not as much as the rest of it. */
  share?: number;
}
/** What an emote adds to the pose there is, at its fullest. Angles in radians. */
export interface Gesture {
  /** Whether each arm is in it, the left one first. */
  uses: [boolean, boolean];
  arms: [Arm, Arm];
  /** Forward, turned and to the side. */
  spine: Vector3; head: Vector3;
  /** How far the eyes are shut, 0..1; the ears pricked, or laid back; how much livelier the tail is; and how far the wings beat. */
  shut: number; ears: number; wag: number; wings: number;
  /** The upper body over the waist, as the spine. */
  chest: Vector3;
  /** What the hips and the feet do, for a dance; null for what leaves them be. */
  body: Stance | null;
}

/** Where a foot is: off its place under the hip, to the guest's left, up and forward, in metres. `y` is 0 while any of the sole is on the floor. */
export interface Step { x: number; y: number; z: number; /** Toes down, or up. */ pitch: number; /** Toes to the left. */ turn: number }
/** The hips and feet of a dance. */
export interface Stance {
  /** The hips, off where they stand at rest: to the left, up, and forward, in metres. A foot on the floor holds them down to where its leg reaches. */
  x: number; y: number; z: number;
  /** Forward, turned to the left, and to the side. */
  pitch: number; yaw: number; roll: number;
  /** The left foot, and the right one. */
  feet: [Step, Step];
  /** How far the whole guest has turned on the spot, to the left. */
  turn: number;
}

/** What a guest's arms have to work with, seen from the chest bone. */
export interface Reach {
  shoulder: Vector3; upper: number; fore: number;
  /** From the wrist to the middle of the palm, and from there out to the palm's own surface. */
  palm: number; thick: number;
  /** Half the width of the hand. */
  half: number;
  /** How far forward the front of the body is at a height: clothes and all. */
  front(y: number): number;
  /** How far out to the side it is there, and how far back. */
  side(y: number): number;
  back(y: number): number;
  /** The height of the belly's middle, and of the hips. */
  belly: number; hips: number;
  /** How long a leg is, and how far the hip joints are from the middle. */
  leg: number; hip: number;
}

const { abs, max, min, sqrt } = Math;
/** Room for what is worn over the body. */
const CLOTH = 0.03;

/** How much floor a guest takes up. */
export const radiusOf = (rig: Rig): number => min(0.36, max(0.2, rig.rest('armL').x * 1.42));
/** How far forward a guest bends from the waist for both hands to get to `spots`, seen from the chest: `side` is 1 for the left hand. */
export function leanFor(r: Reach, rig: Rig, spots: readonly (readonly [side: number, at: Vector3])[]): number {
  const long = (r.upper + r.fore + r.palm) * 0.95, up = rig.rest('chest').y - rig.rest('spine').y, p = new Vector3();
  for (let a = 0; a < 0.5; a += 0.01) if (spots.every(([side, at]) => bent(p.copy(at), a, up).distanceTo(out.copy(r.shoulder).setX(r.shoulder.x * side)) <= long)) return a;
  return 0.5;
}
/** A spot in the room as the chest sees it when bent forward by `a`; the chest is `up` over the waist. */
export function bent(p: Vector3, a: number, up: number): Vector3 { const y = p.y + up, z = p.z, c = Math.cos(a), s = Math.sin(a); return p.set(p.x, y * c + z * s - up, z * c - y * s); }
export function reachOf(spec: CharacterSpec, rig: Rig): Reach {
  const chest = rig.rest('chest'), shoulder = rig.rest('armL').clone().sub(chest), elbow = rig.rest('foreL'), wrist = rig.rest('handL');
  const palm = spec.paws.glove.find((p) => p.name === 'palmL')!, half = (palm.max[2] - palm.min[2]) / 2 / 0.92;
  const torso = spec.body.filter((p) => !p.paint && !p.carve && ['hips', 'spine', 'chest'].includes(p.bone));
  // In from well clear of the body to its skin, along x or z.
  const skin = (y: number, x: number, z: number): number => {
    let d = 0.5;
    while (d > 0 && !torso.some((p) => p.dist(x * d, y + chest.y, z * d) <= 0)) d -= 0.005;
    return d + CLOTH + spec.furLength * 0.5;
  };
  const kept = (out: (y: number) => number): ((y: number) => number) => {
    const heights = new Map<number, number>();
    return (y) => { const k = Math.round(y * 100); let d = heights.get(k); if (d === undefined) heights.set(k, (d = out(y))); return d; };
  };
  return {
    shoulder, upper: rig.rest('armL').distanceTo(elbow), fore: elbow.distanceTo(wrist), palm: half * 1.12, thick: half * 0.64, half,
    front: kept((y) => skin(y, 0, 1) - chest.z), side: kept((y) => skin(y, 1, 0)), back: kept((y) => skin(y, 0, -1) + chest.z),
    belly: (rig.rest('spine').y * 0.75 + chest.y * 0.25) - chest.y, hips: rig.rest('hips').y - chest.y, leg: spec.legs.thigh + spec.legs.shin, hip: spec.legs.hipWidth,
  };
}

export const arm = (): Arm => ({ upper: new Vector3(), fore: new Vector3(), fingers: new Vector3(), palm: new Vector3() });
const wrist = new Vector3(), way = new Vector3(), out = new Vector3();

/** Bends arm `a` so that the middle of its palm is at `at`, its fingers and palm already set. `pole` is the way the elbow points. */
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

/** How far a wrist bends before the hand turns with the forearm instead: past this a glove's cuff would come away from the sleeve. */
export const WRIST = 0.6;
const along = new Quaternion(), across = new Vector3(), spot = new Vector3();
/**
 * Bends arm `a` as `put` does, with a wrist no further round than it goes. `middle` says where the palm's middle has to be for the way
 * the hand points: where that turns, what the hand is at stays where it is.
 */
export function bring(a: Arm, r: Reach, side: number, middle: (a: Arm, to: Vector3) => Vector3, pole: Vector3): void {
  put(a, r, side, middle(a, spot), pole);
  // The forearm moves a little as the hand turns, so it takes a few goes, more of them at full stretch.
  for (let i = 0; i < 16; i++) {
    const over = a.fingers.angleTo(a.fore) - WRIST;
    if (over < 0.004) return;
    along.setFromAxisAngle(across.crossVectors(a.fingers, a.fore).normalize(), over);
    a.fingers.applyQuaternion(along); a.palm.applyQuaternion(along);
    put(a, r, side, middle(a, spot), pole);
  }
}

/** A gesture with nothing in it yet. */
export const nothing = (): Gesture => ({ uses: [true, true], arms: [arm(), arm()], spine: new Vector3(), head: new Vector3(), chest: new Vector3(), shut: 0, ears: 0, wag: 0, wings: 0, body: null });
