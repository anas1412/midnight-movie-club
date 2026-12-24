import { CatmullRomCurve3, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { CharacterSpec } from './spec';

/**
 * Where a tail goes when its guest sits down. Behind a sitter there is only the seat's back, so a tail
 * left behind them went straight through it. Here it is brought round the hip and laid along the seat
 * like the soft thing it is: on the cushion beside the leg and over the front edge if there is
 * room for it there; or, thick as a fox's in an armchair, up in the groove between thigh and armrest
 * with its end over the lap. A stiff one, a bird's, folds up against the sitter's own back.
 */

/** The seat as a tail meets it, from the sitter's middle: they face +z, and heights are from the floor. */
export interface SeatShape {
  /** Top of the cushion. */
  y: number;
  /** From the sitter forward to the cushion's front edge. */
  front: number;
  /** Half the clear width between the sitter's middle and what is beside them, on the tail's side. */
  width: number;
  /** How far the armrest beside them stands above the cushion. */
  arm: number;
  /** On a stool or a small chair: how far out the cushion ends. The tail hangs down past it. */
  open?: number;
  /** Which side the tail goes: 1 to the sitter's left (+x), -1 to their right. */
  tail: 1 | -1;
}

/** The tail and the legs it lies beside. */
export interface TailShape {
  /** The length of each stretch between joints, the tip's included. */
  lengths: number[];
  /** Its radius along the middle, where it is thickest, and at the tip. */
  thick: number; tip: number;
  /** Half the width across the thighs, clothed, and how high they stand above the cushion. */
  hips: number; thigh: number;
  /** The direction of each stretch as the guest was built. */
  rest: Vector3[];
  /** One stiff piece, a bird's, that folds instead of bending. */
  stiff: boolean;
}

/** Measures a guest's tail and thighs, from their shapes and their finished body and clothes. Null for a tail too short to matter. */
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
    // A tail's shapes stand on the middle line: how far they reach across is their radius.
    thick: Math.max(...parts.flat().map((p) => p.max[0])), tip: parts[parts.length - 1][0].max[0],
    hips, thigh: spec.seatRise + (hips - spec.legs.hipWidth), stiff: spec.tailBones === 1,
  };
}

/** Cloth and fur give: a tail this much thicker than its gap still beds down in it. */
const GIVE = 0.82;

/** The line a seated tail lies along, from its base. */
export function tailPath(base: Vector3, seat: SeatShape, t: Omit<TailShape, 'rest' | 'stiff'>): CatmullRomCurve3 {
  const { tail: s, y: c, front } = seat, gap = Math.max(0.02, seat.width - t.hips);
  const r = t.thick * GIVE, beside = r <= gap / 2;
  const p = (x: number, y: number, z: number): Vector3 => new Vector3(s * x, y, z);
  if (seat.open) {
    // Over the side of a stool too small to share, straight down, and what is left along the floor behind.
    const x = Math.max(seat.open, t.hips * 0.9) + t.thick + 0.02, floor = t.thick + 0.012;
    return new CatmullRomCurve3([
      base.clone(), p(x * 0.7, Math.max(c + t.thick, base.y - 0.03), base.z + 0.02), p(x, c - 0.03, base.z + 0.05), p(x + 0.01, c - 0.2, base.z + 0.05),
      p(x + 0.03, Math.min(c - 0.26, floor + 0.13), base.z + 0.02), p(x + 0.08, floor, base.z - 0.12), p(x + 0.1, floor, base.z - 0.75),
    ], false, 'centripetal');
  }
  if (beside) {
    // Down round the hip onto the cushion, along it against the thigh, and over the edge.
    const x = t.hips + r, lie = c + t.thick, e = front + t.tip + 0.035;
    return new CatmullRomCurve3([
      base.clone(), p(t.hips * 0.72, Math.max(lie, base.y - 0.05), base.z - 0.005), p(x, lie + 0.01, base.z + 0.13),
      p(x, lie, front * 0.55), p(x, lie + 0.004, front - 0.05), p(x, c - 0.03, e), p(x, c - 0.2, e + 0.01), p(x, c - 0.75, e + 0.01),
    ], false, 'centripetal');
  }
  // Resting on the thigh on one side and the armrest on the other, then across the knees.
  const groove = c + Math.min(seat.arm, t.thigh) + Math.sqrt(Math.max(0, t.thick * t.thick - (gap * gap) / 4)) * 0.9;
  const x = t.hips + gap / 2, over = c + t.thigh + t.thick * 0.85;
  return new CatmullRomCurve3([
    base.clone(), p(t.hips * 0.8, (base.y + groove) / 2 + 0.02, base.z + 0.012), p(x, groove, base.z + 0.16), p(x, groove, front * 0.5),
    p(t.hips * 0.7, over, front * 0.8), p(0, over, front * 0.88), p(-t.hips, over - 0.01, front * 0.84), p(-t.hips - 0.4, over - 0.1, front * 0.8),
  ], false, 'centripetal');
}

/** The joints' places along the path, each its own bone's length from the one before; the last is the tip. */
export function layTail(path: CatmullRomCurve3, lengths: number[], out: Vector3[]): Vector3[] {
  const steps = 160, at = new Vector3(), was = new Vector3();
  out[0].copy(path.points[0]);
  let k = 0;
  was.copy(out[0]);
  for (let i = 0; i < lengths.length; i++) {
    const from = out[i], want = lengths[i];
    // Along the line until a bone's length away as the crow flies, then back to it exactly.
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

/**
 * Turns joints laid out in the guest's own space into the bones' own rotations. `rest` holds each
 * stretch's direction before posing; `parent` is the hips' rotation. Every bone is swung the short way
 * from where its parent carries it, so the tail bends without wringing.
 */
export function bendTail(joints: Vector3[], rest: Vector3[], parent: Quaternion, out: Quaternion[]): void {
  const world = parent.clone(), inverse = new Quaternion();
  for (let i = 0; i < rest.length; i++) {
    want.subVectors(joints[i + 1], joints[i]).normalize().applyQuaternion(inverse.copy(world).invert());
    swing.setFromUnitVectors(rest[i], want);
    out[i].copy(swing);
    world.multiply(swing);
  }
}

/** How deep a ball at (x, y, z), `r` across its half, is into what stands around: metres, 0 when it is clear. In the guest's own space. */
export type Touch = (x: number, y: number, z: number, r: number) => number;

/** How far a tail is bent to give way, in radians: at its root, and at each joint after. A bird's stiff one only folds down, at the root. */
export interface Bend { root: number; joint: number }
/** The furthest a tail bends round altogether, and how close to its owner's middle it may come, in radians and metres. */
const ROUND = 3, SELF = 0.12;
/** How much of the bend the root may take, against one for each joint after it: a little if that will do, most of it with their back to a wall. */
const ROOTS = [0.35, 1.2, 2.5];

/** How deep a tail bent like this goes into what is around it, one figure for each spot tried along it. */
export function tailDepths(t: TailShape, base: Vector3, reach: number, sway: number, touch: Touch, bend: Bend, out: number[] = []): number[] {
  out.length = 0;
  let { x, y, z } = base, turn = 0;
  if (t.stiff) {
    // One piece from the root to the tip of its longest feather, turned down about the root.
    const d = t.rest[0], long = (reach + z) / -d.z, k = Math.cos(bend.root), s = Math.sin(bend.root), dy = d.y * k + d.z * s, dz = d.z * k - d.y * s;
    for (const f of [0.6, 0.8, 1]) out.push(touch(x, y + dy * long * f, z + dz * long * f, 0.02));
    return out;
  }
  const n = t.lengths.length;
  for (let i = 0; i < n; i++) {
    turn += sway + (i ? bend.joint : bend.root);
    const d = t.rest[i], len = t.lengths[i], s = Math.sin(turn), k = Math.cos(turn), dx = d.x * k + d.z * s, dz = d.z * k - d.x * s;
    // The first stretch is in its owner's clothes, and goes wherever they stand.
    if (i > 0) for (const f of [0.5, 1]) {
      const px = x + dx * len * f, pz = z + dz * len * f, r = i === n - 1 && f === 1 ? t.tip : t.thick * 0.8;
      out.push(touch(px, y + d.y * len * f, pz, r) + Math.max(0, SELF + r - Math.hypot(px, pz)));
    }
    x += dx * len; y += d.y * len; z += dz * len;
  }
  return out;
}

const depths: number[] = [], tried: Bend = { root: 0, joint: 0 };
/**
 * How a standing guest's tail gets out of the way of what is behind and beside them. A tail is soft:
 * it gives way to a wall, a chair or someone's legs, and never holds its owner back. Writes to `out`
 * the least bend that clears everything, keeping to the side `out` is already on. `sway` is the bend
 * each joint has anyway.
 */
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
