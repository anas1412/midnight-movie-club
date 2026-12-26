import { CanvasTexture, CatmullRomCurve3, Matrix4, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3, Color } from 'three';
import type { Rig } from '../rig';
import { ellipsoid, type Prim, type V3 } from '../sdf';
import { surface } from './fittings';

/**
 * Tails. One smooth line through the joints, with a thickness that swells and tapers along it, cut into a
 * stretch for each bone: the stretches meet exactly, so nothing shows where one bone ends and the next begins.
 */
export interface Tail {
  prims: Prim[];
  /** A place along it, `u` in bones from the root: the middle, which way it runs, and its radius. */
  at(u: number): { p: Vector3; t: Vector3; r: number };
}

const { sin, cos, PI, max, min, hypot, sqrt } = Math;

/** `radii` are at the joints, the tip's last. `rings` are bands of another colour: where, how long, and which. */
export function tailOf(joints: V3[], radii: number[], look: { color: number; fur: number; rings?: { at: number; long: number; color: number; fur?: number }[] }): Tail {
  const n = joints.length - 1, line = new CatmullRomCurve3(joints.map((j) => new Vector3(...j)), false, 'centripetal'), CUTS = 9;
  const width = (u: number): number => {
    // Through the radii without a corner at any of them.
    const i = min(n - 1, Math.floor(u)), f = u - i, r = (k: number): number => radii[max(0, min(n, k))], a = r(i), b = r(i + 1), m0 = (b - r(i - 1)) / 2, m1 = (r(i + 2) - a) / 2;
    return max(0.002, (2 * f ** 3 - 3 * f * f + 1) * a + (f ** 3 - 2 * f * f + f) * m0 + (3 * f * f - 2 * f ** 3) * b + (f ** 3 - f * f) * m1);
  };
  const at = (u: number): { p: Vector3; t: Vector3; r: number } => { const v = max(0, min(n, u)); return { p: line.getPoint(v / n), t: line.getTangent(min(0.9999, max(0.0001, v / n))).normalize(), r: width(v) }; };
  const prims = joints.slice(0, -1).map((from, i): Prim => {
    const cut = Array.from({ length: CUTS + 1 }, (_, k) => { const q = at(i + k / CUTS); return [q.p.x, q.p.y, q.p.z, q.r]; }), low: V3 = [9, 9, 9], high: V3 = [-9, -9, -9];
    for (const c of cut) for (let a = 0; a < 3; a++) { low[a] = min(low[a], c[a] - c[3]); high[a] = max(high[a], c[a] + c[3]); }
    const near = (x: number, y: number, z: number): { d: number; u: number } => {
      let d = 9, u = 0;
      for (let k = 0; k < CUTS; k++) {
        const a = cut[k], b = cut[k + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
        const h = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))), e = hypot(px - bx * h, py - by * h, pz - bz * h) - a[3] - (b[3] - a[3]) * h;
        if (e < d) { d = e; u = (k + h) / CUTS; }
      }
      return { d, u };
    };
    return {
      name: `tail${i}`, bone: `tail${i}`, paint: false, k: 0.002, color: look.color, fur: look.fur, fine: false, carve: false, side: 0,
      ends: [from, joints[i + 1]], radii: [radii[i], radii[i + 1]], min: low, max: high,
      dist: (x, y, z) => near(x, y, z).d, along: (x, y, z) => i + near(x, y, z).u,
    };
  });
  for (const [k, g] of (look.rings ?? []).entries()) {
    const q = at(g.at), side = new Vector3(1, 0, 0), up = new Vector3().crossVectors(q.t, side).normalize(), wide = q.r * 1.5 + 0.01;
    prims.push(ellipsoid(`ring${k}`, `tail${min(n - 1, Math.floor(g.at))}`, q.p.toArray() as V3, [wide, wide, g.long / 2], { color: g.color, fur: g.fur ?? look.fur, paint: true, axes: [side.toArray() as V3, up.toArray() as V3, q.t.toArray() as V3] }));
  }
  return { prims, at };
}

/** A flight feather's two vanes, seen from above: barbs slanting out from the shaft, and dark bars across if it has them. */
function vane(color: number, edge: number, bars: number | null): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const x = c.getContext('2d')!, hex = (v: number, k = 1): string => `#${new Color(v).multiplyScalar(k).getHexString()}`;
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, hex(color)); g.addColorStop(0.7, hex(color)); g.addColorStop(1, hex(edge));
  x.fillStyle = g; x.fillRect(0, 0, 128, 512);
  if (bars !== null) for (let i = 0; i < 6; i++) { x.fillStyle = hex(bars); x.globalAlpha = 0.5; x.beginPath(); const y = 60 + i * 76; x.moveTo(0, y + 14); x.quadraticCurveTo(64, y - 16, 128, y + 14); x.lineTo(128, y + 40); x.quadraticCurveTo(64, y + 10, 0, y + 40); x.fill(); }
  for (let y = -60; y < 560; y += 4) for (const s of [-1, 1]) { x.globalAlpha = 0.08 + 0.05 * sin(y * 1.7); x.strokeStyle = y % 8 ? '#000' : '#fff'; x.beginPath(); x.moveTo(64, y); x.lineTo(64 + s * 64, y + 46); x.stroke(); }
  x.globalAlpha = 1;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}

export interface Fan { root: V3; /** How far below level it points, radians. */ drop: number; count: number; long: number; wide: number; spread: number; color: number; edge: number; bars?: number; /** How much shorter the outermost are than the middle one. */ step: number }

/** The short feathers over the root of a fan: flat like it, wide where they leave the body, tapering out along the top of it. */
export function coverts(f: Fan, color: number): Prim {
  const s = sin(f.drop), c = cos(f.drop), out = f.long * 0.12;
  return ellipsoid('coverts', 'tail0', [0, f.root[1] - s * out + c * 0.004, f.root[2] - c * out - s * 0.004], [f.wide * 0.78, 0.017, f.long * 0.34], { color, fur: 0.55, k: 0.03, axes: [[1, 0, 0], [0, c, -s], [0, -s, -c]] });
}

/** A bird's tail: flat feathers laid over one another, the middle one on top, all on one bone. */
export function tailFan(rig: Rig, f: Fan): void {
  const bone = rig.bone('tail0'), rest = rig.rest('tail0'), half = (f.count - 1) / 2, back = new Vector3(0, -sin(f.drop), -cos(f.drop)), up = new Vector3(0, cos(f.drop), -sin(f.drop)), across = new Vector3(-1, 0, 0);
  const vanes = new MeshStandardMaterial({ map: vane(f.color, f.edge, f.bars ?? null), roughness: 0.62 }), quill = new MeshStandardMaterial({ color: new Color(f.color).multiplyScalar(1.5).addScalar(0.006), roughness: 0.7 });
  for (let i = 0; i < f.count; i++) {
    const o = i - half, k = Math.abs(o) / half, long = f.long * (1 - f.step * k * k), turn = -o * f.spread;
    // Narrow at the root, widest near the end, and rounded off there.
    const shape = (t: number): number => (f.wide / 2) * (0.42 + 0.58 * sin(min(1, t * 1.35) * PI / 2)) * (t > 0.86 ? sqrt(max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1);
    const blade = surface(22, 14, (r, c) => { const a = c * PI * 2, w = shape(r); return [cos(a) * w, 0.0011 * sin(a) - 9 * (cos(a) * w) ** 2 + 0.03 * long * sin(r * PI), r * long]; }, true);
    const uv = blade.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.5 + cos(((j % 15) / 14) * PI * 2) / 2, Math.floor(j / 15) / 22);
    const shaft = surface(12, 6, (r, c) => { const a = c * PI * 2, w = 0.0016 * (1 - 0.8 * r); return [cos(a) * w, sin(a) * w + 0.0012 + 0.03 * long * sin(r * 0.97 * PI), r * 0.97 * long]; }, true);
    const place = new Matrix4().makeBasis(across, up, back).multiply(new Matrix4().makeRotationY(turn));
    place.setPosition(f.root[0] - rest.x + o * 0.0035, f.root[1] - rest.y - up.y * 0.0024 * Math.abs(o) * 1.2, f.root[2] - rest.z - up.z * 0.0024 * Math.abs(o) * 1.2);
    for (const [g, m] of [[blade, vanes], [shaft, quill]] as const) { g.applyMatrix4(place); const mesh = new Mesh(g, m); mesh.castShadow = m === vanes; mesh.receiveShadow = true; bone.add(mesh); }
  }
}
