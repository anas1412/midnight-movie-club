import { CatmullRomCurve3, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { CharacterSpec } from './spec';

export interface SeatShape {
  y: number;
  front: number;
  width: number;
  arm: number;
  open?: number;
  tail: 1 | -1;
}

export interface TailShape {
  lengths: number[];
  thick: number; tip: number;
  hips: number; thigh: number;
  rest: Vector3[];
  stiff: boolean;
}

export function measureTail(spec: CharacterSpec, worn: BufferGeometry[]): TailShape | null {
  const parts = Array.from({ length: spec.tailBones }, (_, i) => spec.body.filter((p) => p.bone === `tail${i}` && p.ends));
  if (!parts.length || parts.some((p) => !p.length)) return null;
  const from = parts.map((p) => new Vector3(...p[0].ends![0])), to = parts.map((p) => new Vector3(...p[p.length - 1].ends![1]));
  const hip = spec.bones.find((b) => b.name === 'thighL')!.pos[1];
  let hips = 0;
  for (const g of worn) {
    const at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (at.getY(i) > hip - 0.12 && at.getY(i) < hip - 0.03) hips = Math.max(hips, Math.abs(at.getX(i)));
  }
  return {
    lengths: from.map((a, i) => a.distanceTo(to[i])), rest: from.map((a, i) => to[i].clone().sub(a).normalize()),
    thick: Math.max(...parts.flat().map((p) => p.max[0])), tip: parts[parts.length - 1][0].max[0],
    hips, thigh: spec.seatRise + (hips - spec.legs.hipWidth), stiff: spec.tailBones === 1,
  };
}

const GIVE = 0.82;

export function tailPath(base: Vector3, seat: SeatShape, t: Omit<TailShape, 'rest' | 'stiff'>): CatmullRomCurve3 {
  const { tail: s, y: c, front } = seat, gap = Math.max(0.02, seat.width - t.hips);
  const r = t.thick * GIVE, beside = r <= gap / 2;
  const p = (x: number, y: number, z: number): Vector3 => new Vector3(s * x, y, z);
  if (seat.open) {
    const x = Math.max(seat.open, t.hips * 0.9) + t.thick + 0.02, floor = t.thick + 0.012;
    return new CatmullRomCurve3([
      base.clone(), p(x * 0.7, Math.max(c + t.thick, base.y - 0.03), base.z + 0.02), p(x, c - 0.03, base.z + 0.05), p(x + 0.01, c - 0.2, base.z + 0.05),
      p(x + 0.03, Math.min(c - 0.26, floor + 0.13), base.z + 0.02), p(x + 0.08, floor, base.z - 0.12), p(x + 0.1, floor, base.z - 0.75),
    ], false, 'centripetal');
  }
  if (beside) {
    const x = t.hips + r, lie = c + t.thick, e = front + t.tip + 0.035;
    return new CatmullRomCurve3([
      base.clone(), p(t.hips * 0.72, Math.max(lie, base.y - 0.05), base.z - 0.005), p(x, lie + 0.01, base.z + 0.13),
      p(x, lie, front * 0.55), p(x, lie + 0.004, front - 0.05), p(x, c - 0.03, e), p(x, c - 0.2, e + 0.01), p(x, c - 0.75, e + 0.01),
    ], false, 'centripetal');
  }
  const groove = c + Math.min(seat.arm, t.thigh) + Math.sqrt(Math.max(0, t.thick * t.thick - (gap * gap) / 4)) * 0.9;
  const x = t.hips + gap / 2, over = c + t.thigh + t.thick * 0.85;
  return new CatmullRomCurve3([
    base.clone(), p(t.hips * 0.8, (base.y + groove) / 2 + 0.02, base.z + 0.012), p(x, groove, base.z + 0.16), p(x, groove, front * 0.5),
    p(t.hips * 0.7, over, front * 0.8), p(0, over, front * 0.88), p(-t.hips, over - 0.01, front * 0.84), p(-t.hips - 0.4, over - 0.1, front * 0.8),
  ], false, 'centripetal');
}

export function layTail(path: CatmullRomCurve3, lengths: number[], out: Vector3[]): Vector3[] {
  const steps = 160, at = new Vector3(), was = new Vector3();
  out[0].copy(path.points[0]);
  let k = 0;
  was.copy(out[0]);
  for (let i = 0; i < lengths.length; i++) {
    const from = out[i], want = lengths[i];
    for (;;) {
      k++;
      path.getPoint(Math.min(1, k / steps), at);
      const d = at.distanceTo(from);
      if (d >= want || k >= steps) { out[i + 1].copy(at).sub(from).setLength(want).add(from); break; }
      was.copy(at);
    }
  }
  return out;
}

const want = new Vector3(), swing = new Quaternion();

export function bendTail(joints: Vector3[], rest: Vector3[], parent: Quaternion, out: Quaternion[]): void {
  const world = parent.clone(), inverse = new Quaternion();
  for (let i = 0; i < rest.length; i++) {
    want.subVectors(joints[i + 1], joints[i]).normalize().applyQuaternion(inverse.copy(world).invert());
    swing.setFromUnitVectors(rest[i], want);
    out[i].copy(swing);
    world.multiply(swing);
  }
}

export type Touch = (x: number, y: number, z: number, r: number) => number;

export interface Bend { root: number; joint: number }
const ROUND = 3, SELF = 0.12;
const ROOTS = [0.35, 1.2, 2.5];

export function tailDepths(t: TailShape, base: Vector3, reach: number, sway: number, touch: Touch, bend: Bend, out: number[] = []): number[] {
  out.length = 0;
  let { x, y, z } = base, turn = 0;
  if (t.stiff) {
    const d = t.rest[0], long = (reach + z) / -d.z, k = Math.cos(bend.root), s = Math.sin(bend.root), dy = d.y * k + d.z * s, dz = d.z * k - d.y * s;
    for (const f of [0.6, 0.8, 1]) out.push(touch(x, y + dy * long * f, z + dz * long * f, 0.02));
    return out;
  }
  const n = t.lengths.length;
  for (let i = 0; i < n; i++) {
    turn += sway + (i ? bend.joint : bend.root);
    const d = t.rest[i], len = t.lengths[i], s = Math.sin(turn), k = Math.cos(turn), dx = d.x * k + d.z * s, dz = d.z * k - d.x * s;
    if (i > 0) for (const f of [0.5, 1]) {
      const px = x + dx * len * f, pz = z + dz * len * f, r = i === n - 1 && f === 1 ? t.tip : t.thick * 0.8;
      out.push(touch(px, y + d.y * len * f, pz, r) + Math.max(0, SELF + r - Math.hypot(px, pz)));
    }
    x += dx * len; y += d.y * len; z += dz * len;
  }
  return out;
}

const depths: number[] = [], tried: Bend = { root: 0, joint: 0 };
export function giveWay(t: TailShape, base: Vector3, reach: number, sway: number, touch: Touch, out: Bend): Bend {
  const was = t.stiff ? out.root : out.root + out.joint * (t.lengths.length - 1), joints = t.lengths.length - 1;
  const total = (b: Bend): number => { let sum = 0; for (const d of tailDepths(t, base, reach, sway, touch, b, depths)) sum += d; return sum; };
  let least = Infinity;
  const attempt = (bend: number): void => {
    const cost = total(tried) * 60 + Math.abs(bend) + Math.abs(tried.root) * 0.4 + Math.abs(bend - was) * 0.3;
    if (cost < least) { least = cost; out.root = tried.root; out.joint = tried.joint; }
  };
  if (t.stiff) {
    const fold = Math.atan2(-t.rest[0].z, Math.max(0.05, -t.rest[0].y)) * 0.9;
    for (let k = 0; k <= 10; k++) { tried.root = (fold * k) / 10; tried.joint = 0; attempt(tried.root); }
    return out;
  }
  tried.root = tried.joint = 0;
  if (total(tried) === 0) { out.root = out.joint = 0; return out; }
  for (const root of ROOTS) for (let k = -15; k <= 15; k++) {
    const bend = (ROUND * k) / 15;
    tried.joint = bend / (root + joints); tried.root = tried.joint * root;
    attempt(bend);
  }
  return out;
}
