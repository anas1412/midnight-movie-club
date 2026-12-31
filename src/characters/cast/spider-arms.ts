import { BufferAttribute, CylinderGeometry, DoubleSide, Group, LatheGeometry, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { damp } from '../../core/math';
import { add, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { Motion } from '../animator';
import type { Rig } from '../rig';
import type { V3 } from '../sdf';
import type { BoneSpec } from '../spec';
import { ARM_DROP } from './build';
import { surface, wire } from './fittings';
import { glovedHand, POSES, WRIST, type HandPose } from './spider-hands';

const { sin, cos, PI, max, min, abs, exp } = Math;
const ease = (v: number): number => { const t = max(0, min(1, v)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

type Pair = '' | 'high' | 'low';
interface Limb { pair: Pair; shoulder: V3; upper: number; fore: number; r: [number, number]; cuff: number }
export const LIMBS: Limb[] = [
  { pair: '', shoulder: [0.112, 0.89, 0], upper: 0.2, fore: 0.185, r: [0.036, 0.0225], cuff: 0.42 },
  { pair: 'high', shoulder: [0.094, 0.85, -0.042], upper: 0.185, fore: 0.18, r: [0.036, 0.026], cuff: 0.42 },
  { pair: 'low', shoulder: [0.084, 0.77, -0.036], upper: 0.17, fore: 0.17, r: [0.034, 0.025], cuff: 0.42 },
];
const SIDES = [['L', 1], ['R', -1]] as const;
export const boneOf = (pair: Pair, part: 'arm' | 'fore' | 'hand', s: 'L' | 'R'): string => (pair ? `${pair}${part[0].toUpperCase()}${part.slice(1)}${s}` : `${part}${s}`);
const out = (side: number): Vector3 => new Vector3(side * cos(ARM_DROP), -sin(ARM_DROP), 0), back = (side: number): Vector3 => new Vector3(side * sin(ARM_DROP), cos(ARM_DROP), 0);

export function extraBones(): BoneSpec[] {
  const list: BoneSpec[] = [];
  for (const l of LIMBS) for (const [s, side] of SIDES) {
    const u = out(side), at = (d: number): V3 => [side * l.shoulder[0] + u.x * d, l.shoulder[1] + u.y * d, l.shoulder[2]];
    if (l.pair) list.push({ name: boneOf(l.pair, 'arm', s), parent: 'chest', pos: at(0) }, { name: boneOf(l.pair, 'fore', s), parent: boneOf(l.pair, 'arm', s), pos: at(l.upper) }, { name: boneOf(l.pair, 'hand', s), parent: boneOf(l.pair, 'fore', s), pos: at(l.upper + l.fore) });
  }
  const held = (name: string, pair: Pair, s: 'L' | 'R'): BoneSpec => { const hand = boneOf(pair, 'hand', s); return { name, parent: hand, pos: list.find((b) => b.name === hand)!.pos }; };
  return [...list, held('coin', 'high', 'L'), held('watch', 'low', 'L')];
}

const inward = (side: number): Matrix4 => { const u = out(side), v = back(side); return new Matrix4().makeBasis(new Vector3().crossVectors(v, u), v, u); };

function skin(g: BufferGeometry, rig: Rig, from: string, to: string, share: (i: number) => number): BufferGeometry {
  const n = g.getAttribute('position').count, bones = new Float32Array(n * 4), pulls = new Float32Array(n * 4), a = rig.indexOf(from), b = rig.indexOf(to);
  for (let i = 0; i < n; i++) { const k = share(i); bones[i * 4] = a; bones[i * 4 + 1] = b; pulls[i * 4] = 1 - k; pulls[i * 4 + 1] = k; }
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new BufferAttribute(pulls, 4));
  return g;
}

function sleeve(l: Limb, side: number, rig: Rig, s: 'L' | 'R'): BufferGeometry {
  const u = out(side), v = back(side), end = l.upper + l.fore * l.cuff, rows = 64, cols = 40, tall = rows + 1;
  const g = surface(rows, cols, (k, c) => {
    const d = k * end, a = c * 2 * PI, bend = (d - l.upper) / 0.03, gather = ease((d - end + 0.035) / 0.035), top = 1 - ease(d / 0.03);
    const r = mix(l.r[0], l.r[1] + 0.006, d / (l.upper + l.fore)) + 0.0065 * exp(-(((d - end + 0.034) / 0.03) ** 2)) - 0.004 * gather
      + 0.0016 * exp(-bend * bend) * sin(d * 420 + 1.6 * cos(a)) + 0.0011 * sin(a * 9 + 2 * sin(d * 40)) * (gather + 0.5 * top) + 0.0009 * sin(d * 95 + 2.2 * sin(a + side));
    return [side * l.shoulder[0] + u.x * d + v.x * sin(a) * r, l.shoulder[1] + u.y * d + v.y * sin(a) * r, l.shoulder[2] + cos(a) * r];
  }, true), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((i % (cols + 1)) / cols) * 7, (Math.floor(i / (cols + 1)) / tall) * 9);
  return skin(g, rig, boneOf(l.pair, 'arm', s), boneOf(l.pair, 'fore', s), (i) => ease(((Math.floor(i / (cols + 1)) / rows) * end - l.upper + 0.028) / 0.056));
}

function gauntlet(l: Limb, side: number, rig: Rig, s: 'L' | 'R'): BufferGeometry {
  const u = out(side), v = back(side), from = l.fore * (l.pair ? l.cuff + 0.06 : 0.3), to = l.fore + 0.006, rows = 44, cols = 30, start = [side * l.shoulder[0] + u.x * l.upper, l.shoulder[1] + u.y * l.upper, l.shoulder[2]];
  const g = surface(rows, cols, (k, c) => {
    const d = mix(from, to, k), a = c * 2 * PI, near = ease((d - to + 0.045) / 0.03), hem = k < 0.03 ? 0.0012 : 0;
    const r = mix(l.r[1] + (l.pair ? 0.0035 : 0.0085), WRIST + 0.0004, ease((d - from) / (to - from - 0.01)) ** (l.pair ? 0.8 : 1.5)) + hem + near * 0.0009 * sin(d * 900 + 1.5 * sin(a * 2)) + (1 - near) * 0.0004 * sin(d * 260 + 3 * sin(a));
    return [start[0] + u.x * d + v.x * sin(a) * r, start[1] + u.y * d + v.y * sin(a) * r, start[2] + cos(a) * r];
  }, true);
  return skin(g, rig, boneOf(l.pair, 'fore', s), boneOf(l.pair, 'hand', s), (i) => ease((mix(from, to, Math.floor(i / (cols + 1)) / rows) - l.fore + 0.012) / 0.022));
}

const HOLDS: Record<string, keyof typeof POSES> = { L: 'laid', R: 'poised', highL: 'coin', highR: 'loupe', lowL: 'chain', lowR: 'pearls' };
const LENS = 0.03, STEM = 0.052, GRIP: V3 = [0, -0.0165, 0.0405];
const lensAt = (side: number): Vector3 => new Vector3(-side * (STEM + LENS + 0.012), GRIP[1], GRIP[2]);

function coin(g: Object3D, gold: Material, dark: Material, r: number): void {
  const disc = new LatheGeometry([[0, -0.0013], [r * 0.8, -0.0013], [r * 0.86, -0.0019], [r * 0.97, -0.0019], [r, -0.0012], [r, 0.0012], [r * 0.97, 0.0019], [r * 0.86, 0.0019], [r * 0.8, 0.0013], [0, 0.0013]].map(([x, y]) => new Vector2(x, y)), 44).rotateX(PI / 2);
  add(g, disc, gold);
  for (const f of [1, -1]) {
    add(g, new SphereGeometry(1, 14, 10).scale(r * 0.2, r * 0.27, 0.0016), gold, { y: -r * 0.12, z: f * 0.0013 }); add(g, new SphereGeometry(1, 12, 8).scale(r * 0.12, r * 0.12, 0.0014), gold, { y: r * 0.22, z: f * 0.0013 });
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const q = 0.5 - i * 0.36; add(g, wire([[s * r * 0.08, r * (0.12 - i * 0.05), f * 0.0015], [s * r * 0.36, r * (0.12 + q * 0.62), f * 0.0021], [s * r * 0.6, r * q * 0.95 - r * 0.08, f * 0.0014]], 0.0005, 8), gold, { cast: false }); }
    add(g, new TorusGeometry(r * 0.79, 0.0005, 5, 40), dark, { z: f * 0.0014, cast: false });
  }
}

function loupe(g: Object3D, side: number, brass: Material, ebony: Material, glass: Material): void {
  const t = -side, G = new Group(); G.position.set(...GRIP); G.rotation.z = -t * PI / 2; g.add(G);
  add(G, turned([[0, -0.03], [0.0045, -0.029], [0.006, -0.022], [0.0052, 0], [0.0046, 0.022], [0.0056, 0.034], [0, 0.034]], 20), ebony);
  add(G, turned([[0, 0.032], [0.0062, 0.032], [0.0064, 0.036], [0.0042, 0.039], [0.0036, 0.046], [0.0052, 0.049], [0.0034, 0.053], [0, 0.053]], 20), brass); add(G, new SphereGeometry(0.0052, 14, 10), brass, { y: -0.0315 });
  const ring = new Group(); ring.position.y = STEM + LENS + 0.012; ring.rotation.y = -t * 0.6435; G.add(ring);
  add(G, new CylinderGeometry(0.0026, 0.0032, 0.014, 10), brass, { y: 0.057 });
  add(ring, new TorusGeometry(LENS, 0.0032, 12, 56), brass); for (const z of [0.0026, -0.0026]) add(ring, new TorusGeometry(LENS - 0.0006, 0.0014, 8, 56), brass, { z });
  add(ring, new SphereGeometry(LENS, 32, 16).scale(1, 1, 0.12), glass, { cast: false, receive: false }).userData.noSolid = true;
}

function watch(g: Object3D, gold: Material, dial: Material, ink: Material, ruby: Material): void {
  const drop = 0.058, r = 0.0225, y = -drop - r - 0.011;
  for (let i = 0; i < 13; i++) add(g, new TorusGeometry(0.0026, 0.0007, 6, 12).scale(0.72, 1, 1), gold, { y: 0.003 - i * 0.00455, ry: i % 2 ? PI / 2 : 0, cast: false });
  add(g, new TorusGeometry(0.0058, 0.0012, 8, 20), gold, { y: y + r + 0.0085 }); add(g, turned([[0, 0], [0.0036, 0], [0.004, 0.0035], [0.003, 0.0055], [0, 0.006]], 14), gold, { y: y + r + 0.0005 });
  const W = new Group(); W.position.y = y; g.add(W);
  add(W, turned([[0, -0.0062], [r * 0.7, -0.0055], [r * 0.96, -0.003], [r * 1.02, 0], [r * 0.98, 0.0035], [r * 0.87, 0.005], [r * 0.84, 0.0036], [0, 0.0036]], 40).rotateX(PI / 2), gold);
  add(W, new CylinderGeometry(r * 0.85, r * 0.85, 0.0004, 36).rotateX(PI / 2), dial, { z: 0.004, cast: false });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, long = i % 3 ? 0.0024 : 0.0042; add(W, new CylinderGeometry(i % 3 ? 0.0003 : 0.0006, i % 3 ? 0.0003 : 0.0006, long, 5), ink, { x: sin(a) * r * 0.7, y: cos(a) * r * 0.7, z: 0.0043, rz: -a, cast: false }); }
  for (const [a, long, w] of [[-0.9, 0.0095, 0.0007], [0.35, 0.0135, 0.0005]]) add(W, new CylinderGeometry(w * 0.4, w, long, 6), ink, { x: sin(a) * long * 0.45, y: cos(a) * long * 0.45, z: 0.0048, rz: -a, cast: false });
  add(W, new SphereGeometry(0.0012, 10, 8), ruby, { z: 0.005, cast: false });
}

function strand(g: Object3D, pearl: Material, down: Vector3, z: number, wide: number, long: number, size: number): void {
  const over = new Vector3(1, 0, 0), n = Math.round((2 * long + 2 * wide) / (size * 1.96)), path = (k: number): Vector3 => {
    const a = k * 2 * PI, x = cos(a), y = sin(a), low = y < 0 ? long * abs(y) ** 0.86 : 0;
    return new Vector3(0, 0.0065 + size + (y > 0 ? 0.0055 * y : 0), z).addScaledVector(over, x * wide * (y < 0 ? 1 - 0.12 * y * y : 1)).addScaledVector(down, low);
  };
  const many = 400, line = Array.from({ length: many + 1 }, (_, i) => path(i / many)), far = [0]; for (let i = 1; i <= many; i++) far.push(far[i - 1] + line[i].distanceTo(line[i - 1]));
  for (let i = 0, j = 0; i < n; i++) { const d = (i / n) * far[many]; while (far[j + 1] < d) j++; const p = line[j].clone().lerp(line[j + 1], (d - far[j]) / (far[j + 1] - far[j])); add(g, new SphereGeometry(size * far[many] / (n * size * 2) * 0.99, 10, 8), pearl, { x: p.x, y: p.y, z: p.z, cast: false }); }
}

interface Reach { at: Vector3; fingers: Vector3; back: Vector3; pole: Vector3; free: boolean }
const reach = (at: V3, fingers: V3, of: V3, pole: V3, free = true): Reach => ({ at: new Vector3(...at), fingers: new Vector3(...fingers).normalize(), back: new Vector3(...of), pole: new Vector3(...pole), free });
export const TABLE = 0.72;
const REST: Record<string, Reach> = {
  L: reach([0.088, TABLE + 0.026, 0.265], [-0.55, -0.12, 0.8], [0.02, 1, 0.12], [1, -0.25, -0.35], false),
  R: reach([-0.098, TABLE + 0.034, 0.262], [0.42, -0.2, 0.86], [-0.05, 0.95, 0.24], [-1, -0.25, -0.35], false),
  highL: reach([0.25, 0.99, 0.13], [-0.12, 0.97, 0.2], [0.42, 0.1, -0.9], [0.75, -0.8, -0.35]),
  highR: reach([-0.265, 0.975, 0.125], [0.6, 0.05, 0.8], [-0.8, 0, 0.6], [-0.75, -0.8, -0.35]),
  lowL: reach([0.262, 0.9, 0.2], [-0.42, 0.05, 0.9], [0.12, 0.95, -0.05], [1, -0.7, -0.4]),
  lowR: reach([-0.268, 0.88, 0.2], [0.3, 0.12, 0.92], [-0.2, 0.95, -0.12], [-1, -0.7, -0.4]),
};
const TALK = reach([-0.12, 0.835, 0.27], [0.12, 0.5, 0.86], [-0.55, -0.62, 0.5], [-1, -0.45, -0.35]);
const EYEING = reach([0, 0, 0], [0.62, 0.02, 0.78], [-0.78, 0.1, 0.62], [-0.9, -0.7, -0.1]), AT_EYE = new Vector3(-0.056, 1.156, 0.186);

interface Holds { pinch: Vector3; spin: Vector3; hang: Vector3 }
function dressArms(held: Holds, rig: Rig, mats: Materials, gold: Material, ruby: Material): void {
  const chest = rig.bone('chest'), c = rig.rest('chest'), G = new Group(); G.position.copy(c).negate(); chest.add(G);
  const satin = mats.maps('satin'), silk = new MeshPhysicalMaterial({ map: satin.map, normalMap: satin.normalMap, roughnessMap: satin.roughnessMap, color: 0xe9dcc6, roughness: 1, sheen: 0.1, sheenRoughness: 0.55, sheenColor: 0xf2e9dc }); silk.normalScale.set(0.25, 0.25);
  const kid = new MeshPhysicalMaterial({ color: 0x17121b, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 2.4 }), stitch = new MeshStandardMaterial({ color: 0x3a2a3c, roughness: 0.7 });
  const linen = new MeshPhysicalMaterial({ color: 0xeee3cf, roughness: 0.55 }), garter = new MeshPhysicalMaterial({ color: 0x6e1020, roughness: 0.5, clearcoat: 0.3, side: DoubleSide });
  const ebony = new MeshPhysicalMaterial({ color: 0x1a0d0a, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }), glass = new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, roughness: 0.03, envMapIntensity: 2, depthWrite: false });
  const pearl = new MeshPhysicalMaterial({ color: 0xf0e4d2, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15 }), dial = new MeshPhysicalMaterial({ color: 0xf6efdf, roughness: 0.35, clearcoat: 1 }), ink = new MeshStandardMaterial({ color: 0x120c10, roughness: 0.5 });
  for (const l of LIMBS) for (const [s, side] of SIDES) {
    const key = `${l.pair}${s}`, u = out(side), v = back(side), lay = inward(side), fore = rig.bone(boneOf(l.pair, 'fore', s)), arm = rig.bone(boneOf(l.pair, 'arm', s)), hand = rig.bone(boneOf(l.pair, 'hand', s));
    const ring = (on: Object3D, d: number, g: BufferGeometry, m: Material): void => { const r = add(on, g, m, { x: u.x * d, y: u.y * d, cast: false }); r.quaternion.setFromRotationMatrix(lay); };
    if (l.pair) {
      add(G, sleeve(l, side, rig, s), silk);
      ring(arm, l.upper * 0.6, new CylinderGeometry(l.r[0] * 0.985, l.r[0] * 0.965, 0.011, 32, 1, true).rotateX(PI / 2), garter);
      ring(fore, l.fore * l.cuff + 0.004, turned([[l.r[1] + 0.0015, -0.012], [l.r[1] + 0.0048, -0.0125], [l.r[1] + 0.0056, -0.011], [l.r[1] + 0.0052, 0.011], [l.r[1] + 0.0042, 0.0125], [l.r[1] + 0.001, 0.012]], 36).rotateX(PI / 2), linen);
      const pin = u.clone().multiplyScalar(l.fore * l.cuff + 0.004).addScaledVector(v, l.r[1] + 0.006); add(fore, new SphereGeometry(0.0042, 14, 10), gold, { x: pin.x, y: pin.y, z: pin.z, cast: false });
    }
    add(G, gauntlet(l, side, rig, s), kid);
    ring(fore, l.fore * 0.83, new TorusGeometry(0.0196, 0.0021, 10, 40), gold);
    if (l.pair !== 'low') { ring(fore, l.fore * 0.83 - 0.0055, new TorusGeometry(0.0203, 0.0013, 8, 40), gold); }
    const made = glovedHand(POSES[HOLDS[key]] as HandPose, side), H = new Group(); H.quaternion.setFromRotationMatrix(lay); hand.add(H);
    add(H, made.geometry, kid); for (const g of made.seams) add(H, g, stitch, { cast: false });
    if (key === 'highR') loupe(H, side, gold, ebony, glass);
    if (key === 'lowR') { const turn = turnOf(REST[key], side, new Quaternion()).multiply(H.quaternion).invert(), down = new Vector3(0, -1, 0).applyQuaternion(turn); strand(H, pearl, down, 0.062, 0.021, 0.082, 0.0036); strand(H, pearl, down, 0.0705, 0.021, 0.108, 0.0036); }
    if (key === 'L') { const R = new Group(); R.position.set(-side * -0.0052, -0.0008, 0.0535); H.add(R); add(R, new TorusGeometry(0.0072, 0.0015, 8, 24), gold, { rx: 0.2 }); add(R, new SphereGeometry(1, 16, 12).scale(0.0046, 0.0032, 0.0056), ruby, { y: 0.0082 }); }
    if (key === 'highL') {
      const bone = rig.bone('coin'), tip = made.tips[0], mid = tip.clone().add(made.thumb).multiplyScalar(0.5), line = tip.clone().sub(made.thumb), C = new Group();
      const y = line.clone().normalize(), seen = new Vector3(0, 0.15, 1).applyQuaternion(turnOf(REST[key], side, new Quaternion()).multiply(H.quaternion).invert()), face = seen.addScaledVector(y, -y.dot(seen)).normalize();
      held.pinch.copy(mid).applyQuaternion(H.quaternion); C.quaternion.copy(H.quaternion).multiply(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, face), y, face)));
      held.spin.copy(y).applyQuaternion(H.quaternion); bone.add(C); coin(C, new MeshPhysicalMaterial({ color: 0xe8b850, metalness: 0.6, roughness: 0.34, envMapIntensity: 3 }), ink, line.length() / 2 - 0.0022);
    }
    if (key === 'lowL') { held.hang.copy(made.tips[0]).add(made.thumb).multiplyScalar(0.5).applyQuaternion(H.quaternion); watch(rig.bone('watch'), gold, dial, ink, ruby); }
  }
}

const ax = new Vector3(), ay = new Vector3(), az = new Vector3(), m1 = new Matrix4(), m2 = new Matrix4(), q = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), qh = new Quaternion();
const S = new Vector3(), T = new Vector3(), D = new Vector3(), P = new Vector3(), U = new Vector3(), F = new Vector3();
const between = (side: number, along: Vector3, other: Vector3, rest: Vector3, into: Quaternion): Quaternion => {
  ax.copy(along).normalize(); az.copy(other).addScaledVector(ax, -ax.dot(other)).normalize(); ay.crossVectors(az, ax);
  m1.makeBasis(ax, ay, az); ax.copy(out(side)); az.copy(rest); ay.crossVectors(az, ax); m2.makeBasis(ax, ay, az).transpose();
  return into.setFromRotationMatrix(m1.multiply(m2));
};
function turnOf(r: Pick<Reach, 'fingers' | 'back'>, side: number, into: Quaternion): Quaternion { return between(side, r.fingers, r.back, back(side), into); }

const FRONT = new Vector3(0, 0, 1), now = { at: new Vector3(), fingers: new Vector3(), back: new Vector3(), pole: new Vector3() };
const blend = (a: Reach, b: Reach, k: number): void => { for (const n of ['at', 'fingers', 'back', 'pole'] as const) now[n].copy(a[n]).lerp(b[n], k); };
const body = new Matrix4(), inverse = new Matrix4(), turned2 = new Quaternion(), eye = new Vector3();

export function keeperArms(): { dress(rig: Rig, mats: Materials, gold: Material, ruby: Material): void; pose(rig: Rig, dt: number, motion: Motion): void } {
  const held: Holds = { pinch: new Vector3(), spin: new Vector3(0, 1, 0), hang: new Vector3() };
  let t = 0, says = 0;
  return { dress: (...on) => dressArms(held, ...on), pose: (rig, dt, motion) => {
    t += dt; says = mix(says, motion.talking > 0 ? 1 : 0, damp(5, dt));
    const sway = sin(t * 0.55), slow = sin(t * 0.37 + 1), look = t % 15, up = ease((look - 5) / 1.1) * (1 - ease((look - 9) / 1.2));
    rig.bone('hips').quaternion.multiply(q.setFromAxisAngle(FRONT, 0.035 + 0.012 * sway)); rig.bone('spine').quaternion.multiply(q.setFromAxisAngle(FRONT, -0.05 - 0.012 * sway)); rig.bone('chest').quaternion.multiply(q.setFromAxisAngle(FRONT, -0.02));
    rig.bone('neck').quaternion.multiply(q.setFromAxisAngle(FRONT, 0.03)); rig.bone('head').quaternion.multiply(q.setFromAxisAngle(FRONT, 0.055 + 0.03 * slow - 0.05 * up + 0.03 * says * sin(t * 2.1)));
    body.identity(); for (const n of ['hips', 'spine', 'chest']) { const b = rig.bone(n); b.updateMatrix(); body.multiply(b.matrix); }
    eye.copy(AT_EYE).sub(rig.rest('head')); for (const n of ['head', 'neck']) { const b = rig.bone(n); b.updateMatrix(); eye.applyMatrix4(b.matrix); } eye.add(rig.rest('chest'));
    inverse.copy(body).invert(); turned2.setFromRotationMatrix(inverse);
    LIMBS.forEach((l, i) => SIDES.forEach(([s, side], j) => {
      const key = `${l.pair}${s}`, rest = REST[key], beat = sin(t * 1.7 + i * 1.3 + j * 2.1);
      blend(rest, rest, 0);
      if (key === 'R' && says > 0.001) { blend(rest, TALK, ease(says)); now.at.x += 0.012 * says * sin(t * 3.1); now.at.y += 0.014 * says * sin(t * 4.3); }
      if (key === 'highR' && up > 0) {
        turnOf(EYEING, side, qh); EYEING.at.copy(lensAt(side)).applyMatrix4(inward(side)).applyQuaternion(qh).negate().add(eye);
        blend(rest, EYEING, up);
      }
      if (rest.free) { now.at.y += 0.0035 * beat; now.at.x += 0.002 * sin(t * 0.9 + i + j); } else { now.at.applyMatrix4(inverse); now.fingers.applyQuaternion(turned2); now.back.applyQuaternion(turned2); }
      if (rest.free) now.at.sub(rig.rest('chest'));
      S.copy(rig.rest(boneOf(l.pair, 'arm', s))).sub(rig.rest('chest')); D.subVectors(now.at, S);
      const far = min(D.length(), l.upper + l.fore - 0.003); D.normalize();
      const c = (l.upper ** 2 + far ** 2 - l.fore ** 2) / (2 * l.upper * far), bend = Math.sqrt(max(0, 1 - c * c));
      P.copy(now.pole).addScaledVector(D, -D.dot(now.pole)).normalize();
      U.copy(D).multiplyScalar(c * l.upper).addScaledVector(P, bend * l.upper); F.copy(D).multiplyScalar(far).sub(U);
      between(side, U, F, FRONT, qa); T.copy(FRONT).applyQuaternion(qa); ay.crossVectors(T, U).normalize(); T.crossVectors(F, ay).normalize();
      between(side, F, T, FRONT, qb); turnOf(now, side, qh);
      rig.bone(boneOf(l.pair, 'arm', s)).quaternion.copy(qa); rig.bone(boneOf(l.pair, 'fore', s)).quaternion.copy(qa.invert().multiply(qb)); rig.bone(boneOf(l.pair, 'hand', s)).quaternion.copy(qb.invert().multiply(qh));
      if (key === 'highL') { const bone = rig.bone('coin'); bone.position.copy(held.pinch); bone.quaternion.setFromAxisAngle(held.spin, 2 * PI * ease(((t + 1) % 6) / 1.3)); }
      if (key === 'lowL') { const bone = rig.bone('watch'); bone.position.copy(held.hang); bone.quaternion.setFromRotationMatrix(m1.copy(body)).multiply(qh).invert().multiply(q.setFromAxisAngle(FRONT, 0.13 * sin(t * 4.6) * (0.6 + 0.4 * sin(t * 0.4)))); }
    }));
  } };
}
