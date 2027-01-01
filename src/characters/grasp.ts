import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BoneSpec } from './spec';
import type { Rig } from './rig';
import type { V3 } from './sdf';
import { ARM_DROP } from './cast/build';

export interface Digit { from: V3; knuckle: V3; tip: V3; r: number }
export interface Hand {
  half: number;
  fingers: Digit[]; thumb: Digit;
}

export interface Grasp { fingers: number; tips: number; thumb: Vector3; x: number; y: number; points?: boolean }

const { cos, sin, hypot, max, min } = Math;
export const JOINTS = ['handGrip', 'handTips', 'handThumb'] as const, INDEX = ['handIndex', 'handIndexTip'] as const;
const mean = (h: Hand, of: (d: Digit) => V3): [number, number] => [0, 1].map((i) => h.fingers.reduce((n, d) => n + of(d)[i], 0) / h.fingers.length) as [number, number];
const roots = (h: Hand): [number, number] => mean(h, (d) => d.from), knuckles = (h: Hand): [number, number] => mean(h, (d) => d.knuckle);

export function fingerBones(wrist: V3, h: Hand): BoneSpec[] {
  const root = roots(h), knuckle = knuckles(h);
  return ([['L', 1], ['R', -1]] as const).flatMap(([s, side]): BoneSpec[] => {
    const at = (x: number, y: number, z: number): V3 => [side * (wrist[0] + cos(ARM_DROP) * x + sin(ARM_DROP) * y), wrist[1] - sin(ARM_DROP) * x + cos(ARM_DROP) * y, wrist[2] + z];
    return [
      { name: `handGrip${s}`, parent: `hand${s}`, pos: at(...root, 0) },
      { name: `handTips${s}`, parent: `handGrip${s}`, pos: at(...knuckle, 0) },
      { name: `handIndex${s}`, parent: `handGrip${s}`, pos: at(...root, 0) },
      { name: `handIndexTip${s}`, parent: `handTips${s}`, pos: at(...knuckle, 0) },
      { name: `handThumb${s}`, parent: `hand${s}`, pos: at(...h.thumb.from) },
    ];
  });
}

type Flat = readonly [number, number] | V3;
const bent = (p: Flat, o: Flat, by: number): [number, number] => {
  const x = p[0] - o[0], y = p[1] - o[1];
  return [o[0] + x * cos(by) + y * sin(by), o[1] - x * sin(by) + y * cos(by)];
};
function near(a: Flat, b: Flat, px: number, py: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = max(0, min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / max(dx * dx + dy * dy, 1e-9)));
  return hypot(a[0] + dx * t - px, a[1] + dy * t - py);
}
const SOFT = 0.1, STEP = 0.02;

export function graspOf(h: Hand, r: number): Grasp {
  const root = roots(h), knuckle = knuckles(h), thick = h.fingers[0].r, y = max(thick * 0.9, h.half * 0.4) + r, { thumb } = h, own = way(thumb);
  const pointed = (turn: number): Vector3 => new Vector3(cos(turn), -sin(turn), 0.12).normalize();
  const clears = (turn: number, x: number): boolean => {
    spun.setFromUnitVectors(own, pointed(turn));
    const [k, t] = [thumb.knuckle, thumb.tip].map((p) => new Vector3(p[0] - thumb.from[0], p[1] - thumb.from[1], p[2] - thumb.from[2]).applyQuaternion(spun)), at = (v: Vector3): [number, number] => [thumb.from[0] + v.x, thumb.from[1] + v.y];
    return min(near(thumb.from, at(k), x, -y), near(at(k), at(t), x, -y)) > r + thumb.r * (1 - SOFT);
  };
  let x = max(root[0] - h.half * 0.15, thumb.from[0] + r * 0.5), turn = 1.75;
  while (!clears(turn, x) && x < 0.3) x += 0.002;
  while (turn > 0.75 && clears(turn - STEP, x)) turn -= STEP;
  const free = (first: number, last: number, d: Digit): boolean => {
    const k = bent(d.knuckle, root, first), t = bent(bent(d.tip, knuckle, last), root, first), from = bent(bent(d.knuckle, knuckle, last), root, first);
    return min(near(bent(d.from, root, first), k, x, -y), near(from, t, x, -y)) > r + d.r * (1 - SOFT) && (t[0] > root[0] + 0.004 || t[1] < -(h.half * 0.45 + d.r));
  };
  let first = -0.45, last = -0.5;
  while (first < 1.3 && h.fingers.every((d) => near(bent(d.from, root, first + STEP), bent(d.knuckle, root, first + STEP), x, -y) > r + d.r * (1 - SOFT) && free(first + STEP, last, d))) first += STEP;
  while (last < 1.5 && h.fingers.every((d) => free(first, last + STEP, d))) last += STEP;
  return { fingers: first, tips: last, thumb: pointed(turn), x, y };
}

const spun = new Quaternion();
const way = (d: Digit): Vector3 => new Vector3(d.tip[0] - d.from[0], d.tip[1] - d.from[1], d.tip[2] - d.from[2]).normalize();
const Z = new Vector3(0, 0, 1), was = new Vector3(), now = new Vector3(), frame = new Matrix4(), a = new Vector3(), b = new Vector3(), c = new Vector3();
const turnOut = (v: Vector3, side: number): Vector3 => v.set(side * (cos(ARM_DROP) * v.x + sin(ARM_DROP) * v.y), -sin(ARM_DROP) * v.x + cos(ARM_DROP) * v.y, v.z);

export function closed(g: Grasp, h: Hand, side: number, out: [Quaternion, Quaternion, Quaternion]): void {
  out[0].setFromAxisAngle(Z, -side * g.fingers); out[1].setFromAxisAngle(Z, -side * g.tips);
  out[2].setFromUnitVectors(turnOut(was.copy(way(h.thumb)), side).normalize(), turnOut(now.copy(g.thumb), side).normalize());
}

const straight = new Quaternion(), unbent = new Quaternion(), reach = new Vector3();
export const bendsOf = ({ fingers: [d] }: Hand): [number, number] => [[d.from, d.knuckle], [d.knuckle, d.tip]].map(([p, q]) => Math.atan2(p[1] - q[1], q[0] - p[0])) as [number, number];
export function pointed(rig: Rig, [base, tip]: readonly [number, number], s: 'L' | 'R', k: number): void {
  const [grip, tips, first, last] = ['handGrip', 'handTips', ...INDEX].map((n) => rig.bone(`${n}${s}`)), side = s === 'L' ? 1 : -1;
  straight.setFromAxisAngle(Z, side * base); unbent.setFromAxisAngle(Z, side * tip);
  first.quaternion.identity().slerp(spun.copy(grip.quaternion).invert().multiply(straight), k);
  reach.copy(tips.position).applyQuaternion(first.quaternion).sub(tips.position).applyQuaternion(spun.copy(tips.quaternion).invert());
  last.position.copy(reach);
  last.quaternion.identity().slerp(spun.copy(grip.quaternion).multiply(tips.quaternion).invert().multiply(unbent), k);
}

export function heldAt(g: Grasp, side: number, at: Vector3, turn: Quaternion): void {
  turnOut(at.set(g.x, -g.y, 0), side);
  a.set(0, -1, 0); turnOut(a, side); b.copy(Z);
  turn.setFromRotationMatrix(frame.makeBasis(a, b, c.crossVectors(a, b)));
}
