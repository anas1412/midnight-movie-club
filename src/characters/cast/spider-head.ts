import { BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, fieldAt, type Prim, type V3 } from '../sdf';
import type { EyeSpec } from '../spec';
import { surface } from './fittings';

const { sin, cos, PI, max, min, abs } = Math;
const INK = 0x2b1a2b, PALE = 0xdcc3bf, HAIR = 0x0f0b12, RUBY = 0xb0101f;
const C: V3 = [0, 1.155, 0.012], R: V3 = [0.121, 0.126, 0.122];
const EYE = { x: 0.0525, y: 1.158, z: 0.106, r: 0.0365 };

export function headPrims(): Prim[] {
  const p: Prim[] = [
    capsule('neck', 'neck', [0, 0.92, 0], [0, 1.04, 0.008], 0.04, 0.036, { color: PALE, fur: 0.1, k: 0.04 }),
    ellipsoid('skull', 'head', C, R, { color: INK, fur: 0.12, k: 0.04 }),
    ellipsoid('jaw', 'head', [0, 1.088, 0.06], [0.052, 0.054, 0.06], { color: PALE, fur: 0.08, k: 0.05 }),
    ellipsoid('chin', 'head', [0, 1.05, 0.094], [0.019, 0.018, 0.02], { color: PALE, fur: 0.05, k: 0.03 }),
    ellipsoid('nose', 'head', [0, 1.122, 0.126], [0.009, 0.013, 0.013], { color: PALE, fur: 0.03, k: 0.014 }),
    ellipsoid('brow', 'head', [0, 1.225, 0.12], [0.022, 0.04, 0.05], { color: INK, fur: 0.1, paint: true }),
  ];
  for (const s of [1, -1]) p.push(ellipsoid(`mask${s}`, 'head', [s * 0.046, 1.14, 0.11], [0.064, 0.082, 0.075], { color: PALE, fur: 0.06, paint: true }), ellipsoid(`cheek${s}`, 'head', [s * 0.05, 1.112, 0.07], [0.034, 0.03, 0.036], { color: PALE, fur: 0.06, k: 0.04 }), ellipsoid(`blush${s}`, 'head', [s * 0.078, 1.108, 0.105], [0.026, 0.018, 0.03], { color: 0xc98f8d, fur: 0.06, paint: true }), ellipsoid(`shade${s}`, 'head', [s * 0.05, 1.168, 0.12], [0.05, 0.036, 0.05], { color: 0x6e3550, fur: 0.05, paint: true }));
  return p;
}

const tube = (pts: V3[], r: (k: number) => number, n = 24, m = 14): BufferGeometry => {
  const path = new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), g = new TubeGeometry(path, n, 1, m), at = g.getAttribute('position'), c = new Vector3();
  for (let i = 0; i <= n; i++) { path.getPointAt(i / n, c); const q = r(i / n); for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; at.setXYZ(k, c.x + (at.getX(k) - c.x) * q, c.y + (at.getY(k) - c.y) * q, c.z + (at.getZ(k) - c.z) * q); } }
  g.computeVertexNormals(); return g;
};

export function hourglass(size: number): BufferGeometry {
  const s = new Shape().moveTo(-0.6, 1).lineTo(0.6, 1).lineTo(0.1, 0).lineTo(0.6, -1).lineTo(-0.6, -1).lineTo(-0.1, 0).lineTo(-0.6, 1);
  return new ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.12, bevelSegments: 2 }).scale(size, size, size);
}

export function dressHead(rig: Rig, mats: Materials): void {
  const head = rig.bone('head'), h = rig.rest('head'), H = new Group(); H.position.set(-h.x, -h.y, -h.z); head.add(H);
  const hair = new MeshPhysicalMaterial({ color: HAIR, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.3, envMapIntensity: 3 }), gem = new MeshPhysicalMaterial({ color: 0x140508, roughness: 0.04, clearcoat: 1, envMapIntensity: 7 }), ruby = new MeshPhysicalMaterial({ color: RUBY, roughness: 0.12, clearcoat: 1, envMapIntensity: 6 }), gold = mats.brass;
  const lip = new MeshPhysicalMaterial({ color: 0x9c0f1e, roughness: 0.25, clearcoat: 0.8, envMapIntensity: 3 }), ivory = new MeshPhysicalMaterial({ color: 0xf1e6d0, roughness: 0.25, clearcoat: 0.7 });
  const F = { prims: headPrims().filter((q) => !q.paint && (q.bone === 'head' || q.bone === 'neck')) }, front = (x: number, y: number): number => { let z = 0.2; while (z > 0 && fieldAt(F, x, y, z) > 0) z -= 0.0005; return z; };
  const E: V3 = [C[0], C[1] + 0.002, C[2] - 0.004];
  const on = (a: number, p: number, out: number): V3 => [E[0] + sin(a) * sin(p) * (R[0] + out), E[1] + cos(p) * (R[1] + out), E[2] + cos(a) * sin(p) * (R[2] + out)];
  add(H, surface(40, 88, (r, c) => {
    const a = (c - 0.5) * 2 * PI, side = abs(a) / PI, part = 0.12, lim = side < 0.27 ? 0.72 + 0.35 * (side / 0.27) ** 2 : side < 0.42 ? 1.07 + 1.13 * ((side - 0.27) / 0.15) ** 0.6 : 2.2 - 0.1 * (side - 0.42), p = max(0.001, r * lim);
    const wave = sin(p * 13 + 1.2 * cos(a * 2) + (a > part ? 0.9 : 0)), flare = 0.013 * max(0, (p - 1.5) / 0.7), roll = r > 0.93 ? (r - 0.93) * -0.17 : 0;
    return on(a + 0.03 * wave, p, 0.0135 + 0.0072 * Math.sign(wave) * abs(wave) ** 0.8 * min(1, p * 1.6) + flare + roll);
  }, true), hair, { cast: false });
  for (const s of [1, -1]) {
    const curl: V3[] = Array.from({ length: 26 }, (_, i) => { const k = i / 25, q = k * PI * 3.1, rr = 0.021 * (1 - k * 0.8); return on(s * (1.13 + (cos(q) * rr - 0.012) / 0.12), 1.76 + (sin(q) * rr) / 0.125, 0.007 + 0.003 * k); });
    add(H, tube(curl, (k) => 0.006 * (1 - 0.65 * k), 60, 8), hair, { cast: false });
    for (const [x, y, z, r] of [[0.033, 1.2205, 0.1165, 0.0145], [0.066, 1.2215, 0.0965, 0.012], [0.094, 1.202, 0.0755, 0.0098]]) {
      add(H, new SphereGeometry(r, 20, 14), gem, { x: s * x, y, z, cast: false });
      add(H, new TorusGeometry(r * 0.98, 0.0012, 6, 24), gold, { x: s * x, y, z: z + r * 0.16, ry: s * x * 6, rx: -0.25, cast: false });
    }
    const lid = add(H, new SphereGeometry(0.0365 * 1.13, 32, 16, 0, PI * 2, 0, PI / 2), new MeshStandardMaterial({ color: 0x5e2440, roughness: 0.55 }), { x: s * 0.0525, y: 1.158, z: 0.106, cast: false }); lid.rotation.set(-0.2, s * 0.3, s * 0.2, 'YXZ');
    const dark = new MeshStandardMaterial({ color: 0x08060a, roughness: 0.6 }), ex = 0.0525, ey = 1.158, ez = 0.112, er = 0.0385, yaw = 0.3;
    const rim = (q: number, out: number, up: number): V3 => { const x = cos(q) * (er + out), y = x * 0.2 + sin(q) * (0.001 + out * 0.9) + up + 0.0045, z = -0.005 + sin(q) * er * 1.12 + out * 0.45; return [s * (ex + x * cos(yaw) + z * sin(yaw)), ey + y, ez + z * cos(yaw) - x * sin(yaw)]; };
    add(H, tube([-0.02, 0.12, 0.25, 0.5, 0.75, 0.96].map((k) => rim(k * PI, 0.0032, 0.002)), (k) => 0.0031 - 0.002 * k, 30, 6), dark, { cast: false });
    for (let i = 0; i < 7; i++) { const q = 0.04 + i * 0.2, l = 0.027 - i * 0.0024; add(H, tube([rim(q, 0.0032, 0.002), rim(q - 0.02, l * 0.55, 0.002), rim(q - 0.02, l * 0.95, 0.013)], (k) => 0.0016 * (1 - 0.75 * k), 8, 5), dark, { cast: false }); }
    add(H, tube([[s * 0.022, 1.2, 0.131], [s * 0.05, 1.2055, 0.124], [s * 0.082, 1.193, 0.1]], (k) => 0.0019 * (1 - 0.6 * k), 14, 6), dark, { cast: false });
    add(H, new ConeGeometry(0.0042, 0.018, 10), ivory, { x: s * 0.012, y: 1.0745, z: front(0.012, 1.075) + 0.0035, rx: PI + 0.1, cast: false });
    add(H, new ConeGeometry(0.0022, 0.0065, 10), gold, { x: s * 0.012, y: 1.067, z: front(0.012, 1.07) + 0.0045, rx: PI + 0.1, cast: false });
    add(H, new SphereGeometry(0.0085, 14, 10), new MeshPhysicalMaterial({ color: 0xefe6d6, roughness: 0.2, clearcoat: 0.8 }), { x: s * 0.122, y: 1.083, z: 0.03, cast: false });
    add(H, new CylinderGeometry(0.001, 0.001, 0.02, 5), gold, { x: s * 0.121, y: 1.098, z: 0.03, cast: false });
  }
  const m = new Shape().moveTo(-1, 0).bezierCurveTo(-0.7, 0.3, -0.4, 0.62, -0.22, 0.6).bezierCurveTo(-0.1, 0.58, -0.05, 0.42, 0, 0.4).bezierCurveTo(0.05, 0.42, 0.1, 0.58, 0.22, 0.6).bezierCurveTo(0.4, 0.62, 0.7, 0.3, 1, 0).bezierCurveTo(0.6, -0.35, 0.35, -0.72, 0, -0.72).bezierCurveTo(-0.35, -0.72, -0.6, -0.35, -1, 0);
  const lips = new ExtrudeGeometry(m, { depth: 0.05, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.22, bevelSegments: 4, curveSegments: 14 }).scale(0.0205, 0.0145, 0.02), lp = lips.getAttribute('position');
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i); lp.setZ(i, lp.getZ(i) * 0.9 + front(x, 1.083 + lp.getY(i)) - 0.0005); }
  lips.computeVertexNormals(); add(H, lips, lip, { y: 1.083, cast: false });
  add(H, tube(([[-0.0195, 1.0835], [-0.009, 1.082], [0, 1.0832], [0.009, 1.082], [0.0195, 1.0835]] as const).map(([x, y]): V3 => [x, y, front(x, y) + 0.0048 - abs(x) * 0.12]), () => 0.0009, 16, 5), new MeshStandardMaterial({ color: 0x3a040a }), { cast: false });
  add(H, surface(3, 80, (r, c) => { const a = c * 2 * PI, p = 0.72 + 0.62 * (1 - cos(a)) / 2; return on(a, p + (r - 0.5) * 0.12, 0.0205 + 0.002 * sin(r * PI)); }, true), mats.velvet(0x8a1626), { cast: false });
  for (const d of [-0.06, 0.06]) add(H, surface(40, 6, (r, c) => { const a = r * 2 * PI, p = 0.72 + 0.62 * (1 - cos(a)) / 2 + d, q = c * 2 * PI, o = on(a, p, 0.0225 + 0.0018 * cos(q)); return [o[0], o[1] + 0.0018 * sin(q), o[2]]; }, true), gold, { cast: false });
  const jewel = new Group(), ja = -0.85, jp = on(ja, 0.79, 0.03); jewel.position.set(...jp); jewel.lookAt(new Vector3(...on(ja, 0.82, 0.3))); H.add(jewel);
  add(jewel, new CylinderGeometry(0.024, 0.026, 0.006, 32).rotateX(PI / 2), gold); add(jewel, new CylinderGeometry(0.02, 0.02, 0.003, 32).rotateX(PI / 2), new MeshPhysicalMaterial({ color: 0x0c080c, roughness: 0.15, clearcoat: 1 }), { z: 0.003 }); add(jewel, hourglass(0.0135), ruby, { z: 0.0045 });
  for (let f = 0; f < 3; f++) add(H, surface(20, 14, (r, c) => { const w = 0.02 * sin(PI * min(1, r * 0.92 + 0.08)) ** 0.7, u = (c - 0.5) * 2, up = r * (0.17 - f * 0.03), fringe = 0.0025 * sin(r * 90 + abs(u) * 6) * abs(u); return [jp[0] - 0.006 - r * r * 0.05 * (1 + f * 0.7) + u * w * 0.5, jp[1] + up + fringe, jp[2] - 0.02 - r * r * 0.05 * (f + 1) + u * w * 0.8]; }), Object.assign(new MeshStandardMaterial({ color: f === 1 ? 0x5e1220 : 0x141016, roughness: 0.7 }), { side: 2 }), { cast: false });
}

export const LID = 0xa8808a;
export const eyes = (): EyeSpec[] => [1, -1].map((s) => ({ pos: [s * EYE.x, EYE.y, EYE.z], radius: EYE.r, iris: 0xc8862a, yaw: s * 0.3 }));
