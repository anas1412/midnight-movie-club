import { CylinderGeometry, DoubleSide, Group, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { add } from '../../render/geometry';
import { markNoSolid } from '../../render/layers';
import type { Materials } from '../../render/materials/library';
import { fingerBones } from '../grasp';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';
import type { Fabric, Wear } from '../tailoring/wear';
import { ARM_DROP, bipedBones, limbs, type Build, type LimbLook } from './build';
import { onFace } from './extras';
import { peak, surface } from './fittings';
import { brow, type Brow } from './hats';
import { mouth } from './heads';
import { paws } from './paws';

const HIDE = 0x8b8a5e, PALE = 0xbdb384, DEEP = 0x6b6a45, HORN = 0x57502f, SCUTE = 0x6a4420, SEAM = 0x2e1c0f, RIM = 0xb08a44;
const { sin, cos, PI, max, min, hypot } = Math;

const B: Build = {
  hips: 0.53, spine: 0.64, chest: 0.79, neck: 0.95, head: [0, 1.09, 0.02],
  shoulder: [0.158, 0.89, 0.005], upperArm: 0.19, foreArm: 0.18,
  hipX: 0.09, hipY: 0.51, kneeY: 0.28, ankleY: 0.08, tail: [[0, 0.5, -0.09], [0, 0.45, -0.14]],
};
const LOOK: LimbLook = { color: HIDE, arm: [0.055, 0.047, 0.041], leg: [0.08, 0.06, 0.048], fur: 0 };
const PAWS = paws(B, { hand: HIDE, foot: DEEP, wrist: LOOK.arm[2], handR: 0.043, footR: 0.05, footLen: 0.12, fur: 0, fingers: 4, long: 1.55, thick: 0.225, toes: 4, pad: PALE, claws: 1.1 }, HORN);

function body(): Prim[] {
  const hide = { color: HIDE, fur: 0 };
  const folds = Array.from({ length: 4 }, (_, i): Prim => ellipsoid(`fold${i}`, 'neck', [0, 0.985 + i * 0.033, 0.006 + i * 0.004], [0.094 - i * 0.003, 0.015, 0.094 - i * 0.002], { color: i % 2 ? HIDE : PALE, fur: 0, k: 0.006, rot: [0.14 - i * 0.05, 0, 0] }));
  return [
    ellipsoid('hips', 'hips', [0, 0.55, 0], [0.152, 0.108, 0.125], { ...hide, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.68, 0.018], [0.158, 0.145, 0.138], { ...hide, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.83, 0.005], [0.155, 0.128, 0.118], { ...hide, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.92, 0], [0, 1.1, 0.02], 0.066, 0.064, { ...hide, k: 0.02 }), ...folds,
    ellipsoid('skull', 'head', [0, 1.2, 0.03], [0.128, 0.108, 0.138], { ...hide, k: 0.05 }),
    ellipsoid('crown', 'head', [0, 1.262, 0.012], [0.098, 0.055, 0.108], { ...hide, k: 0.05 }),
    ellipsoid('snout', 'head', [0, 1.176, 0.146], [0.074, 0.046, 0.068], { color: PALE, fur: 0, k: 0.05 }),
    ellipsoid('beak', 'head', [0, 1.143, 0.158], [0.052, 0.022, 0.056], { color: 0x9b9168, fur: 0, k: 0.022 }),
    ellipsoid('jaw', 'head', [0, 1.121, 0.108], [0.088, 0.034, 0.088], { color: PALE, fur: 0, k: 0.012 }),
    ellipsoid('throat', 'neck', [0, 1.0, 0.085], [0.052, 0.09, 0.045], { color: PALE, fur: 0, paint: true }),
    capsule('tail', 'tail0', [0, 0.5, -0.09], [0, 0.45, -0.14], 0.034, 0.014, { ...hide, k: 0.03 }),
    ...[1, -1].flatMap((side) => [
      ellipsoid(`cheek${side}`, 'head', [side * 0.086, 1.158, 0.062], [0.05, 0.05, 0.07], { ...hide, k: 0.05 }),
      ellipsoid(`ridge${side}`, 'head', [side * 0.076, 1.256, 0.122], [0.044, 0.014, 0.036], { color: DEEP, fur: 0, k: 0.025, rot: [0, 0, side * -0.28] }),
      ellipsoid(`bag${side}`, 'head', [side * 0.078, 1.178, 0.136], [0.034, 0.01, 0.024], { color: HIDE, fur: 0, k: 0.02 }),
    ]),
    ...limbs(B, LOOK), ...PAWS.prims,
  ];
}

const STRIPED: Fabric = { weave: 'poplin', color: 0xe9e4d3, stripe: { color: 0x5f7f9c, gap: 0.011, width: 0.0022 } }, BOTTLE: Fabric = { weave: 'worsted', color: 0x1f3a30 };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x2a1812, sock: 0x26332c, shine: true },
  trousers: { cloth: { weave: 'worsted', color: 0x2c2d2b } },
  shirt: { cloth: STRIPED, collar: 'turned', sleeves: 0.98, cuffs: 'buttoned', links: 0xc9a24a },
  waistcoat: { cloth: BOTTLE, back: { weave: 'satin', color: 0x14241e }, buttons: { count: 6, color: 0xd0a040 }, chain: 'single', closes: 0.62 },
  neck: { kind: 'bow', cloth: { weave: 'satin', color: 0x7a1826 } },
};

export const SHELL = { y: 0.765, z: -0.1, wide: 0.19, tall: 0.24, deep: 0.115 };
const PLATES: [number, number][] = [[0, 0], [0, 0.46], [0, -0.46], [0.48, 0.24], [-0.48, 0.24], [0.48, -0.24], [-0.48, -0.24], [0, 0.86], [0, -0.86], [0.5, 0.72], [-0.5, 0.72], [0.5, -0.72], [-0.5, -0.72], [0.87, 0], [-0.87, 0]];

function carapace(rig: Rig): void {
  const rest = rig.rest('chest'), G = new Group(), { wide, tall, deep } = SHELL; G.position.set(0, SHELL.y - rest.y, SHELL.z); rig.bone('chest').add(G);
  const polish = (color: number): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 1.6 });
  const dome = (u: number, v: number): V3 => { const r = min(1, hypot(u, v)); return [u * wide, v * tall, -deep * Math.sqrt(max(0, 1 - r * r))]; };
  add(G, surface(40, 64, (k, c) => { const a = c * 2 * PI, r = sin((k * PI) / 2); return dome(cos(a) * r, sin(a) * r); }, true), polish(SEAM));
  add(G, surface(12, 168, (k, c) => { const a = c * 2 * PI, q = k * 2 * PI, r = 1 + 0.045 * cos(q) + 0.014 * cos(a * 14); return [cos(a) * wide * r, sin(a) * tall * r, 0.014 * sin(q) + 0.004]; }, true), polish(RIM));
  const plate = polish(SCUTE), heart = polish(0x9a6a30), step = new Vector3();
  for (const [u, v] of PLATES) {
    if (hypot(u, v) > 1.1) continue;
    const near = PLATES.filter(([x, y]) => (x !== u || y !== v) && hypot(x - u, y - v) < 0.75);
    const edge = (a: number): number => { let far = 0.3; for (const [x, y] of near) { const dx = x - u, dy = y - v, d = hypot(dx, dy), on = (cos(a) * dx + sin(a) * dy) / d; if (on > 0.05) far = min(far, d / 2 / on); } while (far > 0.02 && hypot(u + cos(a) * far, v + sin(a) * far) > 0.96) far -= 0.01; return far * 0.93; };
    for (const [grow, rise, look] of [[1, 0.006, plate], [0.42, 0.0115, heart]] as const) add(G, surface(10, 48, (k, c) => {
      const a = c * 2 * PI, r = edge(a) * grow * k, p = dome(u + cos(a) * r, v + sin(a) * r), up = rise * (1 - k ** 5) + 0.0011 * sin(k * 22) * (grow === 1 ? 1 : 0);
      step.set(p[0] / wide ** 2, p[1] / tall ** 2, p[2] / deep ** 2).normalize();
      return [p[0] + step.x * up, p[1] + step.y * up, p[2] + step.z * up];
    }, true), look);
  }
}

function eyeshade(rig: Rig, mats: Materials, at: Brow): void {
  const rest = rig.rest('head'), G = new Group(); G.position.set(at.x, at.y - rest.y, at.z - rest.z); G.rotation.x = -0.3; rig.bone('head').add(G);
  const celluloid = new MeshPhysicalMaterial({ color: 0x0c6a34, emissive: 0x0a4a24, emissiveIntensity: 0.3, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.86, side: DoubleSide, depthWrite: false }), band = mats.leather(0x1a1512);
  add(G, new CylinderGeometry(1, 1, 0.026, 56, 1, true), band, { cast: false }).scale.set(at.rx + 0.004, 1, at.rz + 0.004);
  markNoSolid(add(G, peak(at.rx + 0.003, at.rz + 0.003, 0.074, 1.3, 0.03, 0.003), celluloid, { y: -0.006, cast: false, receive: false }));
  for (const y of [0.0135, -0.0135]) add(G, new TorusGeometry(1, 0.0025, 6, 56).rotateX(PI / 2), band, { y, cast: false }).scale.set(at.rx + 0.005, 1, at.rz + 0.005);
  for (const s of [1, -1]) add(G, new SphereGeometry(0.0055, 10, 8), mats.brass, { x: s * (at.rx + 0.006) * sin(1.25), z: (at.rz + 0.006) * cos(1.25), cast: false });
}

function garters(rig: Rig, mats: Materials): void {
  const silk = mats.velvet(0x7a1826);
  for (const [s, side] of [['L', 1], ['R', -1]] as const) {
    const d = B.upperArm * 0.62;
    add(rig.bone(`arm${s}`), new CylinderGeometry(0.0665, 0.0655, 0.017, 36, 1, true), silk, { x: side * cos(ARM_DROP) * d, y: -sin(ARM_DROP) * d, rz: PI / 2 - side * ARM_DROP, cast: false });
    add(rig.bone(`arm${s}`), new SphereGeometry(0.0065, 12, 8), mats.brass, { x: side * cos(ARM_DROP) * d, y: -sin(ARM_DROP) * d, z: 0.067, cast: false });
  }
}

export function tortoise(): CharacterSpec {
  const prims = body(), bones = bipedBones(B), band = brow(prims, 1.262);
  const spec: CharacterSpec = {
    name: 'Tortoise', bones: [...bones, ...fingerBones(bones.find((b) => b.name === 'handL')!.pos, PAWS.grip)], body: prims, wear: WEAR, paws: PAWS, furLength: 0, scales: 82,
    eyes: [1, -1].map((side) => ({ pos: [side * 0.076, 1.216, 0.142] as V3, radius: 0.031, iris: 0x7a5a1e, yaw: side * 0.34 })), lid: DEEP,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX, step: 0.8 }, seatRise: 0.1, tailBones: 1,
  };
  return { ...spec, dress: (rig, mats) => {
    carapace(rig); eyeshade(rig, mats, band); garters(rig, mats); onFace('spectacles', spec, rig, mats);
    for (const s of [1, -1]) add(rig.bone('head'), new SphereGeometry(0.0062, 12, 8), new MeshPhysicalMaterial({ color: 0x1e1a10, roughness: 0.7 }), { x: s * 0.0165, y: 1.193 - rig.rest('head').y, z: 0.2085 - rig.rest('head').z, cast: false }).scale.set(0.8, 1.1, 0.6);
    mouth(rig, prims, { from: [0, 1.14, 0.08], nose: null, part: 0.14, sag: -0.05, lift: 0.3, round: 1.3, out: 0.001, color: 0x2b2413 });
  } };
}
