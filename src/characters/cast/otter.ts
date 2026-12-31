import { fingerBones } from '../grasp';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';
import type { Fabric, Wear } from '../tailoring/wear';
import { bipedBones, limbs, whiskers, type Build, type LimbLook } from './build';
import { cheeks, mouth, muzzle, roundEars, snub } from './heads';
import { paws } from './paws';
import { tailOf } from './tails';

const COAT = 0x6b4630, DARK = 0x4a2f20, CREAM = 0xdcc6a2, WHITE = 0xf3eee2, BLACK = 0x15141a;

const TAIL: V3[] = [[0, 0.5, -0.07], [0, 0.42, -0.13], [0, 0.32, -0.17], [0, 0.22, -0.185], [0, 0.13, -0.19]];
const TAILED = tailOf(TAIL, [0.062, 0.058, 0.046, 0.032, 0.014], { color: COAT, fur: 0.6 });
const B: Build = {
  hips: 0.55, spine: 0.67, chest: 0.83, neck: 0.99, head: [0, 1.08, 0.005],
  shoulder: [0.155, 0.94, 0], upperArm: 0.2, foreArm: 0.19,
  hipX: 0.085, hipY: 0.53, kneeY: 0.3, ankleY: 0.08, ear: [0.13, 1.25, -0.02], tail: TAIL,
};
const LOOK: LimbLook = { color: COAT, arm: [0.054, 0.046, 0.039], leg: [0.076, 0.056, 0.044], fur: 0.6 };
const PAWS = paws(B, { hand: DARK, foot: DARK, wrist: LOOK.arm[2], handR: 0.042, footR: 0.048, footLen: 0.14, fur: 0.16, fingers: 4, long: 1.66, thick: 0.215, toes: 5, pad: 0x8a6a5a }, 0x1c1410);

function body(): Prim[] {
  const coat = { color: COAT, fur: 0.7 };
  return [
    ellipsoid('hips', 'hips', [0, 0.57, 0], [0.148, 0.11, 0.12], { ...coat, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.71, 0.012], [0.148, 0.15, 0.126], { ...coat, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.87, 0.005], [0.152, 0.13, 0.116], { ...coat, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.97, 0], [0, 1.1, 0.008], 0.088, 0.09, { ...coat, k: 0.06 }),
    ellipsoid('skull', 'head', [0, 1.2, 0.008], [0.152, 0.112, 0.146], { color: COAT, fur: 0.45, k: 0.05 }),
    ...muzzle({ bridge: [[0, 1.196, 0.105], [0, 1.176, 0.166], 0.058, 0.041], pads: [[0.034, 1.147, 0.17], [0.043, 0.034, 0.042]], chin: [[0, 1.122, 0.1], [0, 1.114, 0.158], 0.042, 0.024], color: COAT, under: CREAM, fur: 0.14 }),
    ...cheeks({ at: [0.096, 1.142, 0.055], r: [0.078, 0.062, 0.082], color: CREAM, fur: 0.6 }),
    ...roundEars({ at: [0.139, 1.262, -0.03], r: 0.031, tall: 0.03, thick: 0.016, open: 0.6, lean: 0.75, back: COAT, inside: DARK, fur: 0.25 }),
    ellipsoid('bib', 'head', [0, 1.09, 0.09], [0.125, 0.052, 0.085], { color: CREAM, fur: 0.6, paint: true }),
    ellipsoid('throat', 'neck', [0, 1.02, 0.09], [0.08, 0.1, 0.06], { color: CREAM, fur: 0.6, paint: true }),
    ...[1, -1].map((side) => ellipsoid(`brow${side}`, 'head', [side * 0.072, 1.256, 0.108], [0.026, 0.009, 0.03], { color: 0x9a7550, fur: 0.35, paint: true, rot: [0, 0, side * -0.25] })),
    ...limbs(B, LOOK), ...PAWS.prims, ...TAILED.prims,
  ];
}

const DRILL: Fabric = { weave: 'poplin', color: WHITE }, SATIN: Fabric = { weave: 'satin', color: BLACK };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x0d0d10, sock: 0x131316, shine: true },
  trousers: { cloth: { weave: 'worsted', color: BLACK } },
  shirt: { cloth: DRILL, collar: 'wing', sleeves: 0.02, links: 0xc9a24a },
  waistcoat: { cloth: { weave: 'worsted', color: BLACK }, back: SATIN, buttons: { count: 4, color: 0xc9a24a }, closes: 0.42 },
  jacket: { cloth: DRILL, facing: { weave: 'satin', color: 0xf1ead9 }, lapels: 'shawl', buttons: { count: 2, color: 0xc9a24a }, closes: 0.3, sleeves: 0.97 },
  neck: { kind: 'bow', cloth: SATIN },
};

function dress(rig: Rig, prims: Prim[]): void {
  snub(rig, [0, 1.186, 0.205], 0.027, 0x1c1210, 1.3);
  mouth(rig, prims, { from: [0, 1.147, 0.1], nose: -0.12, part: 0.1, sag: 0.06, lift: 0.22, round: 1.25, out: 0.0035 });
  whiskers(rig, [0.058, 1.147, 0.196], 0.12);
}

export function otter(): CharacterSpec {
  const prims = body(), bones = bipedBones(B);
  return {
    name: 'Otter', bones: [...bones, ...fingerBones(bones.find((b) => b.name === 'handL')!.pos, PAWS.grip)], body: prims, wear: WEAR, paws: PAWS, furLength: 0.02,
    eyes: [1, -1].map((side) => ({ pos: [side * 0.076, 1.216, 0.132] as V3, radius: 0.0285, iris: 0x3a2213, yaw: side * 0.36 })), lid: 0x4f3322,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX }, seatRise: 0.095, tailBones: TAIL.length - 1,
    dress: (rig) => dress(rig, prims),
  };
}
