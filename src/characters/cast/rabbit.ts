import { Group, Vector3 } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { bipedBones, limbs, whiskers, type Build, type LimbLook, type Part } from './build';
import { cheeks, mouth, muzzle, roundEars, snub, sockets, teeth } from './heads';
import { paws } from './paws';
import { earTie, temple } from './hats';
import { softBow, spectacles } from './fittings';
import type { Wear } from '../tailoring/wear';

/** The Rabbit: "the projectionist". A woman, all ears. Round spectacles, Fair Isle over a blouse, a pleated skirt, a ribbon at one ear. */
const WHITE = 0xe6ddd0, PINK = 0xdba6a0;
const VEST = 0x5f7f9a, SHIRT = 0xf0e6cf, BROWN = 0x5a4632, NAVY = 0x1f2a44;

const B: Build = {
  hips: 0.56, spine: 0.67, chest: 0.82, neck: 0.96, head: [0, 1.04, 0.005],
  shoulder: [0.13, 0.92, 0], upperArm: 0.2, foreArm: 0.19,
  hipX: 0.085, hipY: 0.54, kneeY: 0.3, ankleY: 0.085,
  ear: [0.07, 1.31, -0.03], tail: [[0, 0.51, -0.1], [0, 0.54, -0.17]], skirt: true,
};
const LOOK: LimbLook = { color: WHITE, arm: [0.042, 0.035, 0.03], leg: [0.073, 0.05, 0.035], fur: 0.45 };
const HIPS: Part = { c: [0, 0.575, 0], r: [0.144, 0.105, 0.112] };
const BELLY: Part = { c: [0, 0.71, 0.002], r: [0.1, 0.125, 0.088] };
const CHEST: Part = { c: [0, 0.86, 0], r: [0.122, 0.112, 0.094] };
const EYE: V3 = [0.07, 1.212, 0.116];

const PAWS = paws(B, { hand: WHITE, foot: WHITE, wrist: LOOK.arm[2], handR: 0.039, footR: 0.044, footLen: 0.165, fur: 0.16, fingers: 3, long: 1.55, thick: 0.275, toes: 4, claws: 0.8 }, 0x9a8878);

function body(): Prim[] {
  return [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { color: WHITE, fur: 0.6, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: WHITE, fur: 0.6, k: 0.06 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { color: WHITE, fur: 0.7, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.94, 0], [0, 1.06, 0.01], 0.052, 0.049, { color: WHITE, fur: 0.7, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.19, 0.015], [0.135, 0.135, 0.14], { color: WHITE, fur: 0.45, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.182, 0.09], [0, 1.16, 0.168], 0.06, 0.034], pads: [[0.022, 1.138, 0.168], [0.033, 0.029, 0.033]], chin: [[0, 1.108, 0.08], [0, 1.106, 0.15], 0.038, 0.02], color: WHITE, under: WHITE, fur: 0.18 }),
    ...cheeks({ at: [0.082, 1.132, 0.05], r: [0.07, 0.057, 0.07], color: WHITE, fur: 0.8 }),
    ...roundEars({ at: [0.088, 1.475, -0.045], r: 0.044, tall: 0.172, thick: 0.025, open: 0.3, lean: 0.13, tip: 0.1, back: WHITE, inside: PINK, fur: 0.3, furIn: 0.08 }),
    ...sockets({ eye: EYE, r: 0.034, dark: 0xb39a90 }),
    // A scut: short, upright, and turned up at the end.
    ellipsoid('tail', 'tail0', [0, 0.518, -0.142], [0.036, 0.048, 0.03], { color: WHITE, fur: 0.85, k: 0.04, rot: [-0.35, 0, 0] }),
    ...limbs(B, LOOK),
    ...PAWS.prims,
  ];
}

/** A sleeveless pullover over a blouse, and a flannel skirt in knife pleats: a working woman's clothes of about 1925. */
const WEAR: Wear = {
  shoes: { kind: 'strap', color: 0x2c1a10, sock: 0xb9b2a4, heel: 0.012 },
  gloves: { color: 0x263d5c },
  bust: 0.032,
  skirt: { cloth: { weave: 'flannel', color: BROWN }, pleats: 26 },
  shirt: { cloth: { weave: 'poplin', color: SHIRT }, collar: 'turned', sleeves: 1, cuffs: 'buttoned' },
  jersey: { cloth: { weave: 'fairisle', color: 0xffffff }, rib: { weave: 'rib', color: VEST }, neck: 'v', sleeves: false },
  neck: { kind: 'bow', cloth: { weave: 'satin', color: NAVY } },
};

/** Round spectacles, nose, whiskers, bow tie and fingers. */
function dress(rig: Rig, mats: Materials, prims: Prim[], hat?: Hat | null, plain = false): void {
  const h = rig.rest('head');
  // The arms lie along the sides of the head, in the fur, and hook down behind.
  if (!plain) spectacles(rig.bone('head'), mats.brass, [0.066, 1.21 - h.y, 0.176 - h.z], 0.041, 0.34, [[1.222, 0.11, 0.013], [1.227, 0.07, 0.011], [1.23, 0.03, 0.01], [1.226, -0.02, 0.009], [1.205, -0.055, 0.004], [1.18, -0.07, -0.006]].map(([y, z, off]): V3 => [temple(prims, y, z) + off, y - h.y, z - h.z]));
  snub(rig, [0, 1.164, 0.204], 0.0145, 0xc98a8a, 1.3);
  mouth(rig, prims, { from: [0, 1.134, 0.11], nose: -0.17, part: 0.1, sag: 0.07, lift: 0.22, round: 0.9, out: 0.0035, thick: 0.0016 });
  teeth(rig, [0, 1.115, 0.186], 0.0085, 0.015, mats.paper);
  if (hat) hat.put(rig, mats);
  else if (hat === undefined) {
    // A ribbon tied round the root of one ear.
    const e = rig.rest('earL'), ribbon = mats.felt(0x3a5f92), tie = earTie(prims, [0.071, 1.352, -0.0325], new Vector3(0.129, 0.987, -0.1).normalize(), new Vector3(Math.sin(0.3), 0, Math.cos(0.3)), 0.014, 0.0065), knot = new Group();
    knot.position.set(-e.x, -e.y, -e.z);
    add(knot, tie.band, ribbon);
    const bow = softBow(ribbon, 0.042, 0.03);
    bow.position.copy(tie.bow); bow.quaternion.copy(tie.turn);
    knot.add(bow);
    rig.bone('earL').add(knot);
  }
  whiskers(rig, [0.042, 1.138, 0.176], 0.1, 0xb9aea0);
}

export function rabbit(): CharacterSpec {
  const prims = body();
  return {
    name: 'Rabbit',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furLength: 0.03,
    eyes: [
      { pos: EYE, radius: 0.034, iris: 0x7a4428, yaw: 0.36 },
      { pos: [-EYE[0], EYE[1], EYE[2]], radius: 0.034, iris: 0x7a4428, yaw: -0.36 },
    ],
    lid: 0xd9bcb2,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.1,
    tailBones: 1,
    dress: (rig, mats, hat, plain) => dress(rig, mats, prims, hat, plain),
  };
}
