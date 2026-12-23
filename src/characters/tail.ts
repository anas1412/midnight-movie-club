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
