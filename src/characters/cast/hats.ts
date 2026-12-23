import { Group, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Mesh } from 'three';
import { add, turned } from '../../render/geometry';
import { fieldAt, type Field, type Prim } from '../sdf';
import { surface } from './fittings';

/**
 * Hats are fitted to the head they sit on, not placed by eye. Every guest's
 * head is measured from the same shapes its skin is made of, and the hat, the
 * way it sits and the patch of fur pressed flat under it all come from that
 * one measurement.
 */

/** The outline of a head at the height a hat band sits: an oval, centred at `x`, `z`. */
export interface Brow { x: number; y: number; z: number; rx: number; rz: number; /** How far the hat is tipped forward, radians; upright unless given. */ tip?: number }

/** Ears, horns and tufts stand outside a hat; they are not part of the head it fits. */
const skull = (body: Prim[]): Field => ({ prims: body.filter((p) => p.bone === 'head' && !p.paint) });

/** How far the solid reaches from a point inside it, along one direction. */
function reach(f: Field, x: number, y: number, z: number, dx: number, dz: number): number {
  let inside = 0, outside = 0.5;
  if (fieldAt(f, x, y, z) > 0) return 0;
  for (let i = 0; i < 22; i++) {
    const mid = (inside + outside) / 2;
    if (fieldAt(f, x + dx * mid, y, z + dz * mid) <= 0) inside = mid; else outside = mid;
  }
  return inside;
}

/** Measures the head at height `y`. `z` is any point inside the head at that height. */
export function brow(body: Prim[], y: number, z = 0.02): Brow {
  const f = skull(body);
  const front = reach(f, 0, y, z, 0, 1), back = reach(f, 0, y, z, 0, -1);
  const cz = z + (front - back) / 2;
  return { x: 0, y, z: cz, rx: reach(f, 0, y, cz, 1, 0), rz: (front + back) / 2 };
}

/**
 * The height a round base of radius `r` centred at `x`, `z` comes to rest at on top of the head,
 * tipped forward by `tip` to lie along the head where it slopes to the brow.
 */
export function perch(body: Prim[], x: number, z: number, r: number, tip = 0): Brow {
  const f = skull(body), slope = Math.tan(tip);
  let rest = Infinity;
  // The rim rests where the head is lowest under it, so no gap shows anywhere round the edge.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    // Scan down from above the head until the column meets it.
    for (let yy = 2.2; yy > 0.5; yy -= 0.002) if (fieldAt(f, px, yy, pz) <= 0) { rest = Math.min(rest, yy + (pz - z) * slope); break; }
  }
  return { x, y: rest, z, rx: r, rz: r, tip };
}

/**
 * The fur pressed flat by a hat: everything under its footprint from just
 * below the band upward. `wide` is how far the brim reaches beyond the band.
 * Negative inside, for `CharacterSpec.furMask`.
 */
export function pressed(b: Brow, wide = 0, under = 0.012): (x: number, y: number, z: number) => number {
  const rx = b.rx + wide, rz = b.rz + wide, r = Math.min(rx, rz), slope = Math.tan(b.tip ?? 0);
  return (x, y, z) => {
    const qx = (x - b.x) / rx, qz = (z - b.z) / rz;
    return Math.max((Math.sqrt(qx * qx + qz * qz) - 1) * r, b.y - (z - b.z) * slope - under - y);
  };
}

/** A hat group standing on the brow, ready to be filled with parts and tilted. */
export function seat(head: { add(o: Group): unknown }, rest: { x: number; y: number; z: number }, b: Brow, sink = 0): Group {
  const hat = new Group();
  hat.position.set(b.x - rest.x, b.y - sink - rest.y, b.z - rest.z);
  hat.rotation.x = b.tip ?? 0;
  head.add(hat);
  return hat;
}

/**
 * How a soft hat lies on a head. It is cloth: its band follows the head all the way round, whatever its shape,
 * and its rim gives way to the ears. Angles go round from the wearer's left (0) by the front (a quarter turn).
 */
export interface SoftFit {
  /** The middle of the hat, on top of the head. Everything else is measured from here. */
  x: number; y: number; z: number;
  /** How far out the band and the rim are, at an angle. */
  band(a: number): number;
  rim(a: number): number;
  /** The height of the head under a spot. */
  head(x: number, z: number): number;
}

/** Fits a soft hat with a band of radius `r` and a rim `wide`(angle) across, centred over `x`, `z`. */
export function drape(body: Prim[], x: number, z: number, r: number, wide: (a: number) => number): SoftFit {
  const f = skull(body), ears: Field = { prims: body.filter((p) => !p.paint && /^ear/.test(p.bone)) }, N = 72;
  const crown = Math.max(...f.prims.map((p) => p.max[1]));
  const height = (px: number, pz: number): number => {
    let y = crown + 0.02;
    const low = y - 0.2;
    while (y > low && fieldAt(f, px, y, pz) > 0) y -= 0.01;
    if (y <= low) return low;
    let lo = y, hi = y + 0.01;
    for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2; if (fieldAt(f, px, mid, pz) <= 0) lo = mid; else hi = mid; }
    return lo;
  };
  const y = height(x, z);
  const free = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, want = wide(a);
    for (let d = 0.02; d < want; d += 0.003) {
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, on = height(px, pz);
      if (ears.prims.length && (fieldAt(ears, px, on + 0.008, pz) < 0.006 || fieldAt(ears, px, on + 0.022, pz) < 0.006)) return d - 0.003;
    }
    return want;
  });
  // The least of its neighbours, then eased: never further out than there is room for.
  const near = (l: number[], i: number, n: number): number[] => Array.from({ length: 2 * n + 1 }, (_, k) => l[(i + k - n + N) % N]);
  const least = free.map((_, i) => Math.min(...near(free, i, 4))), rims = least.map((_, i) => near(least, i, 4).reduce((s, v) => s + v / 9, 0));
  const rim = (a: number): number => { const q = (((a / (Math.PI * 2)) % 1) + 1) % 1 * N, i = Math.floor(q) % N, k = q - Math.floor(q); return rims[i] * (1 - k) + rims[(i + 1) % N] * k; };
  return { x, y, z, rim, band: (a) => Math.min(r, rim(a) - 0.008), head: (px, pz) => height(x + px, z + pz) - y };
}

/** The fur pressed flat under a soft hat. Negative inside, for `CharacterSpec.furMask`. */
export const flattened = (c: SoftFit): ((x: number, y: number, z: number) => number) => (x, y, z) => {
  const dx = x - c.x, dz = z - c.z;
  if (Math.hypot(dx, dz) > 0.2 || y < c.y - 0.12) return 1;
  return Math.hypot(dx, dz) - c.rim(Math.atan2(dz, dx)) + 0.004;
};

/** How far out the side of the head is at a height and a depth: where the arm of a pair of spectacles lies. */
export const temple = (body: Prim[], y: number, z: number): number => reach(skull(body), 0, y, z, 1, 0);

/** Lays the felt's texture on a turned part at its real size, 12 cm to a tile; `r` is what a radius of 1 stands for. */
export function felted(g: BufferGeometry, profile: [number, number][], r = 1): BufferGeometry {
  const uv = g.getAttribute('uv'), n = profile.length, far = [0], round = Math.max(1, Math.round((Math.max(...profile.map((p) => p[0])) * r * 2 * Math.PI) / 0.12));
  for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot((profile[i][0] - profile[i - 1][0]) * r, profile[i][1] - profile[i - 1][1]));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, far[i % n] / 0.12);
  return g;
}

/**
 * A part turned on a lathe and stretched to the oval of the head. The profile's
 * radii are in multiples of the band: 1 is the head itself at the brow.
 */
export function oval(hat: Group, b: Brow, profile: [number, number][], material: Material, pad = 0, segments = 40): Mesh {
  const m = add(hat, felted(turned(profile, segments), profile, (b.rx + b.rz) / 2), material);
  m.scale.set(b.rx + pad, 1, b.rz + pad);
  return m;
}

/** Points along a quarter-round, for a domed crown: from radius `r` at height `y` up to the centre at `y + h`. */
export function dome(r: number, y: number, h: number, steps = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; out.push([r * Math.cos(a), y + h * Math.sin(a)]); }
  return out;
}

/** The fur pressed flat under a band like that. Negative inside, for `CharacterSpec.furMask`. */
export const banded = (front: number, back: number, wide: number) => (x: number, y: number, z: number): number => {
  const c = (z - 0.01) / (Math.hypot(x, z - 0.01) || 1);
  return Math.abs(y - back - (front - back) * (0.5 + 0.5 * c)) - wide / 2 + 0.001;
};

/** A band tied round the head, following it: `front` and `back` are its heights there, `wide` its width, `pad` how far it stands off the skin. */
export function headband(body: Prim[], front: number, back: number, wide: number, pad: number): BufferGeometry {
  const f = skull(body), z = 0.01;
  return surface(6, 72, (r, c) => {
    const a = c * Math.PI * 2, y = back + (front - back) * (0.5 + 0.5 * Math.cos(a)) + (r - 0.5) * wide, d = reach(f, 0, y, z, Math.sin(a), Math.cos(a)) + pad + 0.0012 * Math.sin(r * Math.PI);
    return [Math.sin(a) * d, y, z + Math.cos(a) * d];
  }, true);
}

/** A ribbon tied round one ear: the band, fitted to the ear all round, and the place in front where its bow goes. `up` runs along the ear and `front` out of its face. */
export function earTie(body: Prim[], at: [number, number, number], up: Vector3, front: Vector3, tall: number, off: number): { band: BufferGeometry; bow: Vector3; turn: Quaternion } {
  const f: Field = { prims: body.filter((p) => /^(head|earL)$/.test(p.bone) && !p.paint && !p.carve) }, z = front.clone().addScaledVector(up, -front.dot(up)).normalize(), x = new Vector3().crossVectors(up, z), N = 48;
  const ring = (a: number, h: number, more: number): Vector3 => {
    const d = x.clone().multiplyScalar(Math.sin(a)).addScaledVector(z, Math.cos(a)), c = new Vector3(...at).addScaledVector(up, h);
    let lo = 0, hi = 0.12;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (fieldAt(f, c.x + d.x * m, c.y + d.y * m, c.z + d.z * m) <= 0) lo = m; else hi = m; }
    return c.addScaledVector(d, lo + off + more);
  };
  return {
    band: surface(6, N, (r, k) => ring(k * Math.PI * 2, (r - 0.5) * tall, 0.0015 * Math.sin(r * Math.PI)).toArray() as [number, number, number], true),
    bow: ring(0, 0, 0.003), turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, up, z)),
  };
}
