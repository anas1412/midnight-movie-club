import { DataTexture, LinearFilter, MeshPhysicalMaterial, RepeatWrapping, RGBAFormat, SRGBColorSpace, Group, Matrix4, Mesh, Vector3, type Bone } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { fieldAt, type Field, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';
import { monocle, spectacles, wire } from './fittings';

/** What goes on a guest's face, fitted to whoever puts it on by feeling round their head for where it can rest. */
export type FaceWear = 'spectacles' | 'horn' | 'dark' | 'pinceNez' | 'monocle';

const { sin, cos, PI, max, min, atan2, abs } = Math;

/** A guest's head as the hands of someone fitting glasses find it: how far out it is at a height, at an angle round from the front to the left. */
class Face {
  readonly eye: V3; readonly r: number; readonly yaw: number;
  /** The line it is measured from runs up through the middle of the skull. */
  readonly mid: number;
  /** How far off the skin a cord lies, so that fur does not swallow it. */
  readonly nap: number;
  readonly who: string;
  private head: Field;
  constructor(spec: CharacterSpec, readonly origin: V3) {
    const e = spec.eyes[0];
    this.who = spec.name;
    this.nap = 0.002 + spec.furLength * 0.32;
    this.eye = e.pos; this.r = e.radius; this.yaw = e.yaw;
    this.head = { prims: spec.body.filter((p) => !p.paint && !/^ear/.test(p.bone) && (p.bone === 'head' || p.bone === 'neck')) };
    // Halfway between the front of the brow and the back of the skull.
    const y = e.pos[1] + e.radius;
    let back = -0.4, front = 0.4;
    while (back < 0.2 && fieldAt(this.head, 0, y, back) > 0) back += 0.004;
    while (front > back && fieldAt(this.head, 0, y, front) > 0) front -= 0.004;
    this.mid = (back + min(front, e.pos[2] + 0.02)) / 2;
  }
  gap(x: number, y: number, z: number): number { return fieldAt(this.head, x, y, z); }
  out(a: number, y: number): number {
    const s = sin(a), c = cos(a);
    let r = 0.36;
    while (r > 0.02) { const d = this.gap(s * r, y, this.mid + c * r); if (d < 0.0008) break; r -= max(0.0008, min(0.02, d * 0.7)); }
    return r;
  }
  /** That place `off` the skin, in the head bone's own space. */
  at(a: number, y: number, off: number): V3 {
    const r = this.out(a, y) + off;
    return [sin(a) * r - this.origin[0], y - this.origin[1], this.mid + cos(a) * r - this.origin[2]];
  }
  /** A place in the head bone's own space. */
  own([x, y, z]: V3): V3 { return [x - this.origin[0], y - this.origin[1], z - this.origin[2]]; }
  angle(x: number, z: number): number { return atan2(x, z - this.mid); }
}

/** How a round glass sits: its middle, how far it is turned to the side, and how far its top leans forward. */
export interface Seat { at: V3; yaw: number; pitch: number }
/** A glass's own right, up and forward. */
const frameOf = (yaw: number, pitch: number): [V3, V3, V3] => { const c = cos(yaw), s = sin(yaw), q = cos(pitch), t = sin(pitch); return [[c, 0, -s], [s * t, q, c * t], [s * q, -t, c * q]]; };
const POINTS = 20;
/**
 * Where a round glass of radius `r` rests before the left eye: right outside the face, all the way round, and before the eye itself, as near
 * as that allows. It may lean and turn a little to lie along the brow and the muzzle, as an optician bends a frame. `thick` is its rim's.
 */
function rests(f: Face, r: number, thick: number): Seat {
  const need = thick + f.nap, [x, y, z] = f.eye;
  let best: Seat = { at: [x, y, z + f.r * 1.4], yaw: 0, pitch: 0 }, least = Infinity;
  for (const yaw of [0, 0.15, 0.3, 0.45, 0.6].filter((v) => v <= max(0.31, f.yaw))) for (const pitch of [-0.24, -0.12, 0, 0.12, 0.24]) for (const dx of [0, 0.006, 0.012]) for (const dy of [-0.004, 0.004]) {
    const [u, v, n] = frameOf(yaw, pitch), cx = x + dx, cy = y + dy;
    // Clear of the eye and its lids, and then of the face at every point of the rim.
    let d = f.r * 1.1 - (dx * n[0] + dy * n[1]);
    // From in front, the eye stays near the middle of its glass.
    const cost = (): number => d + abs(pitch) * 0.012 + 1.2 * Math.hypot(dx + n[0] * d, dy + n[1] * d);
    for (let k = 0; k < POINTS && cost() < least; k++) {
      const q = (k / POINTS) * PI * 2, a = cos(q) * r, b = sin(q) * r, px = cx + u[0] * a + v[0] * b, py = cy + u[1] * a + v[1] * b, pz = z + u[2] * a + v[2] * b;
      for (let step = 0; step < 40; step++) { const g = f.gap(px + n[0] * d, py + n[1] * d, pz + n[2] * d); if (g >= need) break; d += max(0.0008, (need - g) * 0.8); }
    }
    if (cost() < least) { least = cost(); best = { at: [cx + n[0] * d, cy + n[1] * d, z + n[2] * d], yaw, pitch }; }
  }
  return best;
}
/** Every guest's face stays as it is: each is measured once for each kind of glass. */
const fitted = new Map<string, Seat>();
const seated = (f: Face, r: number, thick: number): Seat => { const key = `${f.who} ${r} ${thick}`; let s = fitted.get(key); if (!s) fitted.set(key, (s = rests(f, r, thick))); return s; };

/** Tortoiseshell, or the celluloid made to look like it: honey with dark clouds in it. */
let mottled: DataTexture | null = null;
function shell(): MeshPhysicalMaterial {
  if (!mottled) {
    const W = 128, H = 32, px = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = (x / W) * PI * 2, b = (y / H) * PI * 2, n = sin(a * 5 + 1.3 * sin(b + a * 2)) + 0.8 * sin(a * 9 - b + 2) + 0.5 * sin(a * 17 + b * 2 + 1), k = min(1, max(0, 0.64 + n * 0.34));
      px.set([122 - 94 * k, 60 - 46 * k, 22 - 13 * k, 255], (y * W + x) * 4);
    }
    mottled = new DataTexture(px, W, H, RGBAFormat);
    mottled.colorSpace = SRGBColorSpace; mottled.wrapS = mottled.wrapT = RepeatWrapping; mottled.magFilter = mottled.minFilter = LinearFilter; mottled.needsUpdate = true;
  }
  return new MeshPhysicalMaterial({ map: mottled, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });
}

/** Two round glasses: gold wire, thick tortoiseshell, dark ones, or a pair with no arms that grips the nose and hangs by a cord. */
function glasses(f: Face, head: Bone, mats: Materials, kind: Exclude<FaceWear, 'monocle'>): void {
  const horn = kind === 'horn', thick = horn ? 0.0048 : 0.0024, r = f.r * (f.r > 0.04 ? 1.14 : 1.24), seat = seated(f, r, thick), { yaw, pitch } = seat, [u, v] = frameOf(yaw, pitch), e = seat.at;
  /** A point on the glass's own face, `a` to the side and `b` up. */
  const on = (a: number, b: number): V3 => [e[0] + u[0] * a + v[0] * b, e[1] + u[1] * a + v[1] * b, e[2] + u[2] * a + v[2] * b];
  const side = on(r, r * 0.12), hinge = f.angle(side[0], side[2]), y = side[1], metal = horn ? shell() : kind === 'dark' ? mats.iron : mats.brass;
  // The arms run back along the sides of the head and hook down behind.
  const arm = kind === 'pinceNez' ? [] : [0.2, 0.42, 0.64, 0.86].map((k): V3 => f.at(hinge + (PI * 0.68 - hinge) * k, y + 0.012 * k, f.nap + thick));
  if (arm.length) arm.push(f.at(PI * 0.7, y - 0.012, 0.003));
  // The bridge goes over the nose, never through it.
  const from = on(-r, r * 0.16), over = [1, 0.75, 0.5, 0.25, 0].map((k): V3 => {
    const x = from[0] * k, up = from[1] + r * 0.3 * (1 - k * k);
    let z = from[2] + 0.006 * (1 - k);
    for (let i = 0; i < 40 && k < 1; i++) { const g = f.gap(x, up, z); if (g >= thick + f.nap) break; z += max(0.0008, (thick + f.nap - g) * 0.8); }
    return f.own([x, up, z]);
  });
  spectacles(head, metal, f.own(e), r, yaw, arm, { thick, dark: kind === 'dark', pitch, bridge: [...over, ...over.slice(0, -1).reverse().map(([x, up, z]): V3 => [-x, up, z])] });
  if (kind === 'pinceNez') cord(f, head, mats, on(r + 0.004, -r * 0.42));
}
/** A silk cord from `end`, at the edge of a glass: it hangs off the cheek and is lost under the collar. */
function cord(f: Face, head: Bone, mats: Materials, end: V3): void {
  const from = f.angle(end[0], end[2]), y = end[1], off = f.nap + 0.0035;
  const way: V3[] = [f.own(end), f.at(from + 0.12, y - 0.028, off + 0.004)], low = f.origin[1] - 0.005;
  for (const k of [0.3, 0.55, 0.8]) { const a = from + 0.12 + 0.63 * k, h = y - 0.028 + (low - y + 0.028) * k, free = f.out(from + 0.12, y - 0.028) * (1 - k * k) + f.out(from + 0.75, low) * k * k; way.push(f.at(a, h, max(off, free - f.out(a, h)))); }
  way.push(f.at(from + 0.75, low, 0.002));
  add(head, wire(way, 0.0016, 36), mats.felt(0x15120f), { cast: false });
}

function eyeglass(f: Face, head: Bone, mats: Materials): void {
  const r = f.r * (f.r > 0.04 ? 1.14 : 1.24), { at: e, yaw, pitch } = seated(f, r, 0.0032), [u, v] = frameOf(yaw, pitch), a = r * 0.94 + 0.006, b = -r * 0.42;
  monocle(head, mats.brass, mats.felt(0x15120f), f.own(e), r, yaw, [], pitch);
  cord(f, head, mats, [e[0] + u[0] * a + v[0] * b, e[1] + u[1] * a + v[1] * b, e[2] + u[2] * a + v[2] * b]);
}

/** How this guest's glasses sit, in the room's own space, and how much of a gap a spot has to their face. */
export function fitFor(spec: CharacterSpec, what: FaceWear): Seat & { r: number; gap(x: number, y: number, z: number): number } {
  const f = new Face(spec, [0, 0, 0]), r = f.r * (f.r > 0.04 ? 1.14 : 1.24);
  return { ...seated(f, r, what === 'horn' ? 0.0048 : what === 'monocle' ? 0.0032 : 0.0024), r, gap: (x, y, z) => f.gap(x, y, z) };
}

/** Pushes a hat up off the frames, if its brim comes down over them. `on` are the seats' own rims, in the head bone's space. */
function makeRoom(head: Bone, rims: V3[], hats: Group[]): void {
  const p = new Vector3(), m = new Matrix4();
  for (const hat of hats) {
    let lift = 0;
    hat.updateMatrixWorld(true);
    const into = new Matrix4().copy(hat.matrixWorld).invert().premultiply(hat.matrix);
    hat.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const at = o.geometry.getAttribute('position');
      m.multiplyMatrices(into, o.matrixWorld);
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(m);
        for (const [x, y, z] of rims) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.00012 && p.y < y && p.y > y - 0.05) lift = max(lift, y - p.y);
      }
    });
    hat.position.y += min(lift, 0.025);
  }
  head.updateMatrixWorld(true);
}

/** Puts it on. */
export function onFace(what: FaceWear, spec: CharacterSpec, rig: Rig, mats: Materials): void {
  const h = rig.rest('head'), f = new Face(spec, [h.x, h.y, h.z]), head = rig.bone('head');
  const hats = head.children.filter((o): o is Group => o instanceof Group), { at, yaw, pitch, r } = fitFor(spec, what), [u, v] = frameOf(yaw, pitch), rims: V3[] = [];
  for (let k = 0; k <= 16; k++) for (const side of what === 'monocle' ? [1] : [1, -1]) {
    const q = (k / 16) * PI, a = cos(q) * r, b = sin(q) * r, [x, y, z] = f.own([at[0] + u[0] * a + v[0] * b, at[1] + u[1] * a + v[1] * b, at[2] + u[2] * a + v[2] * b]);
    rims.push([side * x, y + (what === 'horn' ? 0.009 : 0.006), z]);
  }
  makeRoom(head, rims, hats);
  if (what === 'monocle') eyeglass(f, head, mats); else glasses(f, head, mats, what);
}
