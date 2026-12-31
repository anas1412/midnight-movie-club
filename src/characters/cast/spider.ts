import { Group, MeshPhysicalMaterial, SphereGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { fingerBones } from '../grasp';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim } from '../sdf';
import type { CharacterSpec } from '../spec';
import type { Wear } from '../tailoring/wear';
import { bipedBones, limbs, type Build, type LimbLook } from './build';
import { paws } from './paws';
import { extraBones, keeperArms } from './spider-arms';
import { dressHead, eyes, headPrims, hourglass, LID } from './spider-head';

const INK = 0x1c141e;
const B: Build = {
  hips: 0.55, spine: 0.66, chest: 0.8, neck: 0.93, head: [0, 1.01, 0.005],
  shoulder: [0.112, 0.89, 0], upperArm: 0.2, foreArm: 0.185,
  hipX: 0.08, hipY: 0.53, kneeY: 0.295, ankleY: 0.08, tail: [[0, 0.5, -0.07], [0, 0.48, -0.1]], skirt: true,
};
const LOOK: LimbLook = { color: INK, arm: [0.036, 0.029, 0.018], leg: [0.066, 0.045, 0.03], fur: 0 };
const PAWS = paws(B, { hand: INK, foot: INK, wrist: LOOK.arm[2], handR: 0.031, footR: 0.036, footLen: 0.11, fur: 0.1, fingers: 3, long: 1.6, thick: 0.27, toes: 4, pad: INK });

function body(): Prim[] {
  return [
    ellipsoid('hips', 'hips', [0, 0.565, 0], [0.132, 0.1, 0.104], { color: INK, fur: 0.3, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.7, 0.002], [0.078, 0.12, 0.07], { color: INK, fur: 0.3, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.84, 0], [0.106, 0.105, 0.084], { color: INK, fur: 0.3, k: 0.06 }),
    ...headPrims(),
    capsule('tail', 'tail0', [0, 0.5, -0.07], [0, 0.48, -0.1], 0.02, 0.015, { color: INK, fur: 0.1, k: 0.04 }),
    ...limbs(B, LOOK), ...PAWS.prims,
  ];
}
const WEAR: Wear = {
  shoes: { kind: 'strap', color: 0x14101a, sock: 0x241c26, heel: 0.026, shine: true }, gloves: { color: 0x17121b, shine: true, bespoke: true }, bust: 0.034,
  skirt: { cloth: { weave: 'worsted', color: 0x201a22, stripe: { color: 0x6d5a52, gap: 0.014, width: 0.0014 } }, pleats: 0, long: true },
  shirt: { cloth: { weave: 'satin', color: 0xe9dcc6 }, collar: 'turned', sleeves: 0.68, cuffs: 'buttoned', links: 0xc9a24a },
  waistcoat: { cloth: { weave: 'worsted', color: 0x201a22, stripe: { color: 0x8a7060, gap: 0.014, width: 0.0014 } }, back: { weave: 'satin', color: 0x5e1220 }, lapels: { weave: 'satin', color: 0x5e1220 }, buttons: { count: 5, color: 0xd0a040 }, chain: 'double', closes: 0.5 },
  neck: { kind: 'cravat', cloth: { weave: 'satin', color: 0x8a1626 } },
};

function dress(rig: Rig, mats: Materials, arms: ReturnType<typeof keeperArms>): void {
  const gold = mats.brass, ruby = new MeshPhysicalMaterial({ color: 0xb0101f, roughness: 0.12, clearcoat: 1, envMapIntensity: 6 });
  dressHead(rig, mats); arms.dress(rig, mats, gold, ruby);
  const hips = rig.bone('hips'), rest = rig.rest('hips'), A = new Group(); A.position.set(0, 0.68 - rest.y, -0.2); hips.add(A);
  add(A, new SphereGeometry(1, 40, 28).scale(0.15, 0.155, 0.175), mats.velvet(0x1c121e));
  add(A, hourglass(0.05), ruby, { y: 0.1, z: -0.128, rx: -0.75, ry: Math.PI });
}

export function spider(): CharacterSpec {
  const bones = bipedBones(B), arms = keeperArms();
  return {
    name: 'Spider', bones: [...bones, ...fingerBones(bones.find((b) => b.name === 'handL')!.pos, PAWS.grip), ...extraBones()], body: body(), wear: WEAR, paws: PAWS, furLength: 0.008,
    eyes: eyes(), lid: LID, legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX }, seatRise: 0.095, tailBones: 1, dress: (rig, mats) => dress(rig, mats, arms), pose: arms.pose,
  };
}
