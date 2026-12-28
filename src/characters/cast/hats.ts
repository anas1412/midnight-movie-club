import { Group, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Mesh } from 'three';
import { add, turned } from '../../render/geometry';
import { fieldAt, type Field, type Prim, type V3 } from '../sdf';
import { ribbonBow, surface } from './fittings';

export interface Brow { x: number; y: number; z: number; rx: number; rz: number; tip?: number }

const skull = (body: Prim[]): Field => ({ prims: body.filter((p) => p.bone === 'head' && !p.paint) });

function reach(f: Field, x: number, y: number, z: number, dx: number, dz: number): number {
  let inside = 0, outside = 0.5;
  if (fieldAt(f, x, y, z) > 0) return 0;
  for (let i = 0; i < 22; i++) {
    const mid = (inside + outside) / 2;
    if (fieldAt(f, x + dx * mid, y, z + dz * mid) <= 0) inside = mid; else outside = mid;
  }
  return inside;
}

export function topOf(body: Prim[], z: number): number {
  const f = skull(body);
  let y = 2.2;
  while (y > 0.5 && fieldAt(f, 0, y, z) > 0) y -= 0.002;
  return y;
}

export function brow(body: Prim[], y: number, z = 0.02): Brow {
  const f = skull(body);
  const front = reach(f, 0, y, z, 0, 1), back = reach(f, 0, y, z, 0, -1);
  const cz = z + (front - back) / 2;
  return { x: 0, y, z: cz, rx: reach(f, 0, y, cz, 1, 0), rz: (front + back) / 2 };
}

export function perch(body: Prim[], x: number, z: number, r: number, tip = 0): Brow {
  const f = skull(body), slope = Math.tan(tip);
  let rest = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    for (let yy = 2.2; yy > 0.5; yy -= 0.002) if (fieldAt(f, px, yy, pz) <= 0) { rest = Math.min(rest, yy + (pz - z) * slope); break; }
  }
  return { x, y: rest, z, rx: r, rz: r, tip };
}

export function pressed(b: Brow, wide = 0, under = 0.012): (x: number, y: number, z: number) => number {
  const rx = b.rx + wide, rz = b.rz + wide, r = Math.min(rx, rz), slope = Math.tan(b.tip ?? 0);
  return (x, y, z) => {
    const qx = (x - b.x) / rx, qz = (z - b.z) / rz;
    return Math.max((Math.sqrt(qx * qx + qz * qz) - 1) * r, b.y - (z - b.z) * slope - under - y);
  };
}

export function seat(head: { add(o: Group): unknown }, rest: { x: number; y: number; z: number }, b: Brow, sink = 0): Group {
  const hat = new Group();
  hat.position.set(b.x - rest.x, b.y - sink - rest.y, b.z - rest.z);
  hat.rotation.x = b.tip ?? 0;
  head.add(hat);
  return hat;
}

export interface SoftFit {
  x: number; y: number; z: number;
  band(a: number): number;
  rim(a: number): number;
  head(x: number, z: number): number;
}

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
  const near = (l: number[], i: number, n: number): number[] => Array.from({ length: 2 * n + 1 }, (_, k) => l[(i + k - n + N) % N]);
  const least = free.map((_, i) => Math.min(...near(free, i, 4))), rims = least.map((_, i) => near(least, i, 4).reduce((s, v) => s + v / 9, 0));
  const rim = (a: number): number => { const q = (((a / (Math.PI * 2)) % 1) + 1) % 1 * N, i = Math.floor(q) % N, k = q - Math.floor(q); return rims[i] * (1 - k) + rims[(i + 1) % N] * k; };
  return { x, y, z, rim, band: (a) => Math.min(r, rim(a) - 0.008), head: (px, pz) => height(x + px, z + pz) - y };
}

export const flattened = (c: SoftFit): ((x: number, y: number, z: number) => number) => (x, y, z) => {
  const dx = x - c.x, dz = z - c.z;
  if (Math.hypot(dx, dz) > 0.2 || y < c.y - 0.12) return 1;
  return Math.hypot(dx, dz) - c.rim(Math.atan2(dz, dx)) + 0.004;
};

export const temple = (body: Prim[], y: number, z: number): number => reach(skull(body), 0, y, z, 1, 0);

export function felted(g: BufferGeometry, profile: [number, number][], r = 1): BufferGeometry {
  const uv = g.getAttribute('uv'), n = profile.length, far = [0], round = Math.max(1, Math.round((Math.max(...profile.map((p) => p[0])) * r * 2 * Math.PI) / 0.12));
  for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot((profile[i][0] - profile[i - 1][0]) * r, profile[i][1] - profile[i - 1][1]));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, far[i % n] / 0.12);
  return g;
}

export function oval(hat: Group, b: Brow, profile: [number, number][], material: Material, pad = 0, segments = 40): Mesh {
  const m = add(hat, felted(turned(profile, segments), profile, (b.rx + b.rz) / 2), material);
  m.scale.set(b.rx + pad, 1, b.rz + pad);
  return m;
}

export function dome(r: number, y: number, h: number, steps = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; out.push([r * Math.cos(a), y + h * Math.sin(a)]); }
  return out;
}

export interface Fedora {
  crown: number; deep: number; high: number;
  z: number; tip: number;
  from: number;
  brim(a: number): number;
  fall?: number;
}
const curl = (a: number, k: number): number => { const f = Math.sin(a); return k * k * (0.020 * Math.max(0, -f) ** 0.7 + 0.007 * Math.abs(Math.cos(a)) ** 3 - 0.007 * Math.max(0, f) ** 2); };

const sag = (hat: Fedora, a: number): number => (hat.fall ?? 0) * (Math.max(0, 0.25 - Math.sin(a)) / 1.25) ** 1.6;

export function onBrow(prims: Prim[], hat: Fedora, knobs: { at: V3; r: number }[]): Brow {
  const { crown, deep, z, tip, from } = hat, up = Math.cos(tip), out = Math.sin(tip);
  const face = { prims: prims.filter((p) => /^(head|ear)/.test(p.bone) && !p.paint) };
  const solid = (px: number, py: number, pz: number): boolean => fieldAt(face, px, py, pz) <= 0 || knobs.some(({ at, r }) => Math.hypot(px - at[0], py - at[1], pz - at[2]) <= r);
  let high = -0.06;
  for (let k = 0; k <= 1; k += 0.2) for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, x = Math.cos(a), q = Math.sin(a), far = hat.brim(a), px = x * (crown + (far - crown) * k), pz = q * (deep + (far - crown) * k), lift = curl(a, k) - sag(hat, a);
    for (let h = 0.1; h > high; h -= 0.0005) if (solid(px, from + (h + lift) * up - pz * out, z + (h + lift) * out + pz * up)) { high = h; break; }
  }
  high += 0.0015;
  return { x: 0, y: from + high * up, z: z + high * out, rx: crown, rz: deep, tip };
}

export function fedora(head: { add(o: Group): unknown }, headAt: { x: number; y: number; z: number }, fit: Brow, cut: Fedora, felt: Material, ribbon: Material): Group {
  const hat = seat(head, headAt, fit), { crown, deep, high } = cut, TAU = Math.PI * 2;
  add(hat, surface(26, 72, (r, c) => {
    const a = c * TAU, x = Math.cos(a), z = Math.sin(a), t = Math.max(0, (r - 0.6) / 0.4), side = Math.min(1, r / 0.6);
    const taper = 1 - 0.1 * side ** 1.4, wide = taper * Math.cos(t * Math.PI / 2) ** 0.55;
    const pinch = Math.exp(-(((Math.abs(x) - 0.62) / 0.3) ** 2)) * Math.max(0, z) * Math.exp(-(((r - 0.55) / 0.2) ** 2)) * 0.2;
    const px = x * crown * wide * (1 - pinch), pz = z * deep * wide * (1 - pinch * 0.35);
    const top = high * (0.86 + 0.14 * Math.sin(Math.min(1, t) * Math.PI / 2)) , lean = 0.1 * pz;
    const crease = 0.027 * Math.exp(-((px / 0.021) ** 2)) * Math.max(0, 1 - (pz / (deep * 0.98)) ** 2) ** 0.5 * Math.min(1, t * 1.6);
    return [px, (side < 1 ? high * 0.86 * side - sag(cut, a) * (1 - side) : top) + lean * Math.min(1, side) - crease, pz];
  }, true), felt);
  add(hat, surface(18, 72, (r, c) => {
    const a = c * TAU, x = Math.cos(a), z = Math.sin(a), far = cut.brim(a), v = r * 2, k = Math.sin((v <= 1 ? v : 2 - v) * Math.PI / 2), thick = 0.0022 * Math.sqrt(Math.max(0, 1 - k ** 8)) * (v <= 1 ? 1 : -1);
    return [x * (crown * 0.985 + (far - crown) * k), 0.0022 + curl(a, k) - sag(cut, a) + thick, z * (deep * 0.985 + (far - crown) * k)];
  }, true), felt);
  add(hat, surface(4, 72, (r, c) => { const a = c * TAU, y = 0.004 + r * 0.025, up = y / (high * 0.86), taper = 1 - 0.1 * up ** 1.4; return [Math.cos(a) * (crown * taper + 0.0012), y + 0.1 * Math.sin(a) * deep * up - sag(cut, a) * (1 - up), Math.sin(a) * (deep * taper + 0.0012)]; }, true), ribbon);
  add(hat, surface(2, 72, (r, c) => { const a = c * TAU, k = 1 - 0.015 * r; return [Math.cos(a) * (crown - 0.003) * k, 0.001 - 0.028 * r - sag(cut, a), Math.sin(a) * (deep - 0.003) * k]; }, true), ribbon);
  ribbonBow(hat, ribbon, { x: crown + 0.0005, y: 0.0165 - sag(cut, 0) * 0.8, z: 0, ry: Math.PI / 2 }, 0.024, 0.05);
  return hat;
}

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
