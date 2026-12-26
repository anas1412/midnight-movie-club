import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { bipedBones, limbs, whiskers, type Build, type LimbLook, type Part } from './build';
import { cheeks, mouth, muzzle, roundEars, snub } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Raccoon: "the card sharp". Stocky, masked, ringed tail. Ivory dinner jacket, black tie, a red carnation. */
const GREY = 0x827c75, DARK = 0x2b2624, PALE = 0xe4dccf;
const IVORY = 0xe9dfc8, WHITE = 0xf4f0e8, BLACK = 0x17161a, RED = 0x9c1626;

const TAIL: V3[] = [[0, 0.49, -0.06], [0, 0.41, -0.185], [0, 0.385, -0.315], [0, 0.42, -0.445], [0, 0.51, -0.545], [0, 0.625, -0.6]];
const TAILED = tailOf(TAIL, [0.03, 0.052, 0.068, 0.072, 0.064, 0.026], { color: GREY, fur: 1.3, rings: [1.15, 1.95, 2.75, 3.55, 4.75].map((at, i) => ({ at, long: i === 4 ? 0.12 : 0.05, color: DARK })) });
const B: Build = {
  hips: 0.52, spine: 0.63, chest: 0.78, neck: 0.92, head: [0, 1.0, 0.005],
  shoulder: [0.16, 0.88, 0], upperArm: 0.19, foreArm: 0.18,
  hipX: 0.09, hipY: 0.5, kneeY: 0.28, ankleY: 0.08,
  ear: [0.125, 1.25, -0.02], tail: TAIL,
};
const LOOK: LimbLook = { color: GREY, arm: [0.056, 0.047, 0.04], leg: [0.078, 0.058, 0.044], fur: 0.65 };
const HIPS: Part = { c: [0, 0.54, 0], r: [0.155, 0.105, 0.125] };
const BELLY: Part = { c: [0, 0.67, 0.015], r: [0.16, 0.14, 0.135] };
const CHEST: Part = { c: [0, 0.82, 0.005], r: [0.155, 0.125, 0.12] };

const PAWS = paws(B, { hand: 0x3b3532, foot: 0x3b3532, wrist: LOOK.arm[2], handR: 0.042, footR: 0.048, footLen: 0.13, fur: 0.18, fingers: 4, long: 1.72, thick: 0.205, toes: 5, pad: 0x57494a, claws: 1.1 }, 0x14110f);

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { color: GREY, fur: 0.7, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: GREY, fur: 0.7, k: 0.06 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { color: GREY, fur: 0.8, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.9, 0], [0, 1.02, 0.01], 0.07, 0.066, { color: GREY, fur: 0.9, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.14, 0.015], [0.152, 0.13, 0.145], { color: GREY, fur: 0.5, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.142, 0.11], [0, 1.118, 0.222], 0.054, 0.025], pads: [[0.021, 1.1, 0.2], [0.028, 0.023, 0.036]], chin: [[0, 1.084, 0.11], [0, 1.078, 0.192], 0.036, 0.017], color: PALE, under: PALE, fur: 0.14 }),
    ...cheeks({ at: [0.105, 1.088, 0.035], r: [0.072, 0.056, 0.075], color: PALE, fur: 1, ruff: [[0.2, 1.042, -0.02], 0.042] }),
    ...roundEars({ at: [0.122, 1.262, -0.012], r: 0.048, tall: 0.056, thick: 0.026, open: 0.4, lean: 0.32, back: GREY, inside: DARK, fur: 0.35 }),
    // The dark line down the nose, between the two halves of the mask.
    capsule('stripe', 'head', [0, 1.21, 0.165], [0, 1.15, 0.2], 0.014, 0.01, { color: DARK, fur: 0.2, paint: true }),
    ellipsoid('brow', 'head', [0, 1.215, 0.13], [0.15, 0.022, 0.05], { color: PALE, fur: 0.4, paint: true }),
    ...limbs(B, LOOK),
    ...PAWS.prims,
  ];
  p.push(...TAILED.prims);
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R';
    p.push(
      ellipsoid(`mask${s}`, 'head', [side * 0.082, 1.158, 0.135], [0.075, 0.042, 0.06], { color: DARK, fur: 0.3, paint: true, rot: [0, 0, side * -0.3] }),
      ellipsoid(`earRim${s}`, `ear${s}`, [side * 0.142, 1.312, -0.014], [0.05, 0.02, 0.03], { color: PALE, fur: 0.4, paint: true, rot: [0, 0, side * -0.32] }),
    );
  }
  return p;
}

/** Dressed for the casino: an ivory dinner jacket with a black satin shawl collar, as worn with black tie on warm evenings from the 1930s. */
const SATIN: Fabric = { weave: 'satin', color: BLACK };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x0d0d10, sock: 0x131316, shine: true },
  gloves: { color: 0xcfcabf },
  trousers: { cloth: { weave: 'worsted', color: BLACK }, braid: SATIN },
  shirt: { cloth: { weave: 'poplin', color: WHITE }, collar: 'turned', sleeves: 0, links: 0xc9a24a },
  jacket: { cloth: { weave: 'worsted', color: IVORY }, facing: SATIN, lapels: 'shawl', buttons: { count: 1, color: BLACK }, closes: 0.08, sleeves: 1, flower: { weave: 'poplin', color: RED } },
  neck: { kind: 'bow', cloth: SATIN },
};

/** Nose, whiskers and fingers. A gentleman takes his hat off indoors, and the mask is better seen without. */
function dress(rig: Rig, mats: Materials, prims: Prim[], hat?: Hat | null): void {
  hat?.put(rig, mats);
  snub(rig, [0, 1.124, 0.248], 0.02, 0x120c0a);
  mouth(rig, prims, { from: [0, 1.1, 0.145], nose: -0.06, part: 0.13, sag: 0.05, lift: 0.17, round: 1.3, out: 0.0035 });
  whiskers(rig, [0.036, 1.1, 0.202], 0.1);
}

export function raccoon(): CharacterSpec {
  const prims = body();
  return {
    name: 'Raccoon',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furLength: 0.03,
    eyes: [
      { pos: [0.07, 1.16, 0.132], radius: 0.029, iris: 0x4a2f18, yaw: 0.36 },
      { pos: [-0.07, 1.16, 0.132], radius: 0.029, iris: 0x4a2f18, yaw: -0.36 },
    ],
    lid: 0x221d1b,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.095,
    tailBones: TAIL.length - 1,
    dress: (rig, mats, hat) => dress(rig, mats, prims, hat),
  };
}
