import { CylinderGeometry } from 'three';
import { add, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { felted, perch, pressed, seat, type Brow } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { bipedBones, limbs, type Build, type LimbLook, type Part } from './build';
import { cheeks, mouth, muzzle, roundEars, snub, sockets } from './heads';
import { paws } from './paws';
import { tassel } from './fittings';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Bear: "the host". The biggest guest. Fez, bottle-green smoking jacket, bow tie. */
const BROWN = 0x6b4a32, TAN = 0xc9a57a, PAW = 0x3d2b21;
const GREEN = 0x1f4a3a, SHIRT = 0xede0c4, TWEED = 0x8a6d47, OXBLOOD = 0x8e1f2a;

const B: Build = {
  hips: 0.66, spine: 0.8, chest: 0.98, neck: 1.16, head: [0, 1.24, 0.01],
  shoulder: [0.24, 1.12, 0], upperArm: 0.25, foreArm: 0.22,
  hipX: 0.125, hipY: 0.62, kneeY: 0.35, ankleY: 0.1,
  ear: [0.15, 1.56, -0.02], tail: [[0, 0.68, -0.17], [0, 0.69, -0.24]],
};
const LOOK: LimbLook = { color: BROWN, arm: [0.085, 0.072, 0.062], leg: [0.115, 0.088, 0.068], fur: 0.7 };
const HIPS: Part = { c: [0, 0.68, 0], r: [0.22, 0.15, 0.18] };
const BELLY: Part = { c: [0, 0.86, 0.03], r: [0.24, 0.2, 0.2] };
const CHEST: Part = { c: [0, 1.06, 0.01], r: [0.23, 0.17, 0.17] };

const PAWS = paws(B, { hand: PAW, foot: PAW, wrist: LOOK.arm[2], handR: 0.066, footR: 0.07, footLen: 0.17, fur: 0.3, fingers: 4, long: 1.12, thick: 0.27, toes: 5, pad: 0x6a4a3c, claws: 1.5 }, 0x1c1512);

const EYE: V3 = [0.08, 1.45, 0.15];

/** A bear's tail is a stub, shorter than its fur: under a coat there is nothing of it to see. */
function body(): Prim[] {
  return [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { color: BROWN, fur: 0.7, k: 0.06 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: BROWN, fur: 0.7, k: 0.07 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { color: BROWN, fur: 0.8, k: 0.07 }),
    capsule('neck', 'neck', [0, 1.16, 0], [0, 1.27, 0.01], 0.1, 0.095, { color: BROWN, fur: 0.9, k: 0.06 }),
    ellipsoid('skull', 'head', [0, 1.42, 0.015], [0.188, 0.165, 0.17], { color: BROWN, fur: 0.6, k: 0.05 }),
    // A bear's face is dished: the muzzle leaves it well below the brow.
    ...muzzle({ bridge: [[0, 1.395, 0.13], [0, 1.388, 0.246], 0.076, 0.048], pads: [[0.034, 1.36, 0.228], [0.043, 0.035, 0.05]], chin: [[0, 1.34, 0.13], [0, 1.332, 0.216], 0.056, 0.034], color: TAN, under: TAN, fur: 0.16 }),
    ...cheeks({ at: [0.12, 1.355, 0.035], r: [0.085, 0.078, 0.09], color: BROWN, fur: 0.95 }),
    ...roundEars({ at: [0.156, 1.565, -0.015], r: 0.06, thick: 0.03, open: 0.35, lean: 0.35, back: BROWN, inside: TAN, fur: 0.45 }),
    ...sockets({ eye: EYE, r: 0.03, dark: 0x3a261a, brow: { color: BROWN, out: 0.002, up: 1.5 } }),
    ...limbs(B, LOOK),
    ...PAWS.prims,
  ];
}

/**
 * A velvet smoking jacket with quilted satin lapels and cuffs, after a British smoking suit of 1925
 * in the Victoria and Albert Museum (https://collections.vam.ac.uk/item/O78914/), over tan flannels.
 */
const SATIN: Fabric = { weave: 'quilted', color: 0x14281f };
const WEAR: Wear = {
  shoes: { kind: 'slipper', color: 0x4c1420, sock: 0x2b2420, trim: 0xc9a24a },
  gloves: { color: 0x927448 },
  trousers: { cloth: { weave: 'flannel', color: TWEED }, turnUps: true },
  shirt: { cloth: { weave: 'poplin', color: SHIRT }, collar: 'turned', sleeves: 0, links: 0xc9a24a },
  jacket: { cloth: { weave: 'velvet', color: GREEN }, facing: SATIN, cuffs: SATIN, lapels: 'shawl', buttons: { count: 1, color: 0x14281f }, closes: 0.08, sleeves: 0.98, pockets: 'patch' },
  neck: { kind: 'bow', cloth: { weave: 'satin', color: 0x15120f } },
};

/** Fez with a tassel, bow tie, nose and fingers. */
function dress(rig: Rig, mats: Materials, fit: Brow, prims: Prim[], hat?: Hat | null): void {
  const head = rig.bone('head'), h = rig.rest('head');
  if (hat) hat.put(rig, mats);
  else if (hat === undefined) {
    const fez = seat(head, h, fit, 0.004);
    fez.rotation.set(-0.05, 0, -0.08);
    const shape: [number, number][] = [[0, 0], [0.08, 0], [0.066, 0.092], [0.06, 0.096], [0, 0.096]];
    add(fez, felted(turned(shape, 40), shape), mats.felt(OXBLOOD));
    const black = mats.felt(0x15120f);
    // The cord is sewn to the middle of the top, and falls over the edge to a tassel.
    add(fez, new CylinderGeometry(0.006, 0.007, 0.006, 12), black, { y: 0.098 });
    tassel(fez, black, [[0, 0.1, 0], [0.03, 0.101, 0.012], [0.058, 0.1, 0.022], [0.0685, 0.085, 0.026], [0.074, 0.055, 0.028], [0.0765, 0.044, 0.029]], 0.034);
  }
  snub(rig, [0, 1.41, 0.286], 0.033, 0x120c0a);
  mouth(rig, prims, { from: [0, 1.36, 0.16], nose: -0.13, part: 0.13, sag: 0.05, lift: 0.14, round: 1.15, out: 0.0045, thick: 0.0028 });
}

export function bear(): CharacterSpec {
  const prims = body(), fit = perch(prims, 0.01, 0, 0.08);
  return {
    name: 'Bear',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furMask: pressed(fit, 0.006, 0.004),
    furLength: 0.034,
    eyes: [
      { pos: EYE, radius: 0.03, iris: 0x4a2c18, yaw: 0.3 },
      { pos: [-EYE[0], EYE[1], EYE[2]], radius: 0.03, iris: 0x4a2c18, yaw: -0.3 },
    ],
    lid: 0x553a27,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.12,
    tailBones: 1,
    dress: (rig, mats, hat) => dress(rig, mats, fit, prims, hat),
  };
}
