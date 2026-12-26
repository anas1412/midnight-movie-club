import { CylinderGeometry, type MeshPhysicalMaterial } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { perch, pressed, seat, type Brow } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { bipedBones, limbs, whiskers, type Build, type LimbLook, type Part } from './build';
import { cheeks, mouth, muzzle, pointedEars, snub, sockets } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import { beret } from './fittings';
import type { Wear } from '../tailoring/wear';

/** The Cat: "the chanteuse". A woman, slim-waisted, with a long tail. Beret, white roll-neck, a long plum skirt, ropes of pearls. */
const BLUE = 0x70757f, WHITE = 0xe9e4da, PINK = 0xd49a94;
const PLUM = 0x4a2238, CREAM = 0xe9e1d2;

const TAIL: V3[] = [[0, 0.5, -0.075], [0, 0.435, -0.19], [0, 0.44, -0.32], [0, 0.53, -0.42], [0, 0.665, -0.455], [0, 0.8, -0.45], [0, 0.915, -0.5]];
const TAILED = tailOf(TAIL, [0.027, 0.027, 0.026, 0.025, 0.024, 0.022, 0.013], { color: BLUE, fur: 0.75, rings: [...[1.6, 2.4, 3.2, 4].map((at) => ({ at, long: 0.04, color: 0x4c505a })), { at: 5.7, long: 0.13, color: WHITE }] });
const B: Build = {
  hips: 0.55, spine: 0.66, chest: 0.8, neck: 0.93, head: [0, 1.01, 0.005],
  shoulder: [0.118, 0.89, 0], upperArm: 0.2, foreArm: 0.185,
  hipX: 0.08, hipY: 0.53, kneeY: 0.295, ankleY: 0.08,
  ear: [0.103, 1.246, -0.034], tail: TAIL, skirt: true,
};
const LOOK: LimbLook = { color: BLUE, arm: [0.039, 0.033, 0.028], leg: [0.068, 0.047, 0.032], fur: 0.4 };
const HIPS: Part = { c: [0, 0.565, 0], r: [0.134, 0.1, 0.106] };
const BELLY: Part = { c: [0, 0.7, 0.002], r: [0.09, 0.12, 0.08] };
const CHEST: Part = { c: [0, 0.84, 0], r: [0.112, 0.105, 0.088] };
const EYE: V3 = [0.066, 1.17, 0.116];

/** Where the beret sits and how it is cut (fittings.ts). */
export const BERET = { z: 0.06, tip: 0.36, band: 0.062, r: 0.094, high: 0.054, low: 0.9, sink: 0.001 };

const PAWS = paws(B, { hand: WHITE, foot: WHITE, wrist: LOOK.arm[2], handR: 0.037, footR: 0.04, footLen: 0.115, fur: 0.18, fingers: 3, long: 1.45, thick: 0.29, toes: 4, pad: PINK });


function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { color: BLUE, fur: 0.6, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: BLUE, fur: 0.6, k: 0.06 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { color: BLUE, fur: 0.5, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.92, 0], [0, 1.03, 0.01], 0.047, 0.044, { color: BLUE, fur: 0.45, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.15, 0.015], [0.143, 0.128, 0.134], { color: BLUE, fur: 0.45, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.152, 0.1], [0, 1.128, 0.156], 0.046, 0.025], pads: [[0.022, 1.108, 0.156], [0.031, 0.025, 0.03]], chin: [[0, 1.084, 0.08], [0, 1.082, 0.142], 0.034, 0.018], color: BLUE, under: WHITE, fur: 0.18 }),
    ...cheeks({ at: [0.09, 1.108, 0.045], r: [0.068, 0.05, 0.065], color: WHITE, fur: 0.8, ruff: [[0.162, 1.07, 0], 0.034] }),
    ...pointedEars({ root: [0.092, 1.234, -0.026], tip: [0.138, 1.374, -0.04], r: [0.057, 0.007], open: 0.32, back: BLUE, inside: PINK, fur: 0.3 }),
    ...sockets({ eye: EYE, r: 0.036, dark: 0x2c2a32 }),
    ellipsoid('blaze', 'head', [0, 1.165, 0.15], [0.014, 0.05, 0.05], { color: WHITE, fur: 0.25, paint: true }),
    ellipsoid('bib', 'head', [0, 1.02, 0.07], [0.08, 0.07, 0.07], { color: WHITE, fur: 0.9, paint: true }),
    ...limbs(B, LOOK),
    ...PAWS.prims,
  ];
  p.push(...TAILED.prims);
  return p;
}

/** A white ribbed roll-neck, a long flared skirt and ropes of pearls. */
const WEAR: Wear = {
  shoes: { kind: 'strap', color: 0x3a1626, sock: 0xb5a88f, heel: 0.026, shine: true },
  gloves: { color: 0x3a1626, shine: true },
  bust: 0.03,
  skirt: { cloth: { weave: 'flannel', color: PLUM }, pleats: 0, long: true },
  jersey: { cloth: { weave: 'knit', color: CREAM }, rib: { weave: 'rib', color: CREAM }, neck: 'roll', sleeves: true },
  beads: 0xe3c9b4,
};

/** Beret, nose and whiskers. */
function dress(rig: Rig, mats: Materials, fit: Brow, prims: Prim[], worn?: Hat | null): void {
  const head = rig.bone('head'), h = rig.rest('head');
  if (worn) worn.put(rig, mats);
  else if (worn === undefined) {
    // A black beret pulled forward of the ears and down to one side, with its stalk.
    const felt = mats.felt(0x17151a).clone() as MeshPhysicalMaterial, hat = seat(head, h, fit, BERET.sink);
    // Black wool: the light pressed felt catches would turn it grey.
    felt.sheen = 0.15;
    add(hat, beret(fit.rx, BERET.r, BERET.high, BERET.low), felt);
    add(hat, new CylinderGeometry(0.0022, 0.0032, 0.014, 10), felt, { y: BERET.high + 0.005, rz: 0.25 });
  }
  snub(rig, [0, 1.13, 0.185], 0.0125, 0xc98a8a, 1.35);
  mouth(rig, prims, { from: [0, 1.106, 0.1], nose: -0.13, part: 0.12, sag: 0.07, lift: 0.24, round: 0.95, out: 0.003, thick: 0.0016 });
  whiskers(rig, [0.042, 1.108, 0.164], 0.11);
}

export function cat(): CharacterSpec {
  const prims = body(), fit = perch(prims, 0, BERET.z, BERET.band, BERET.tip);
  return {
    name: 'Cat',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furMask: pressed(fit, 0.012, 0.006),
    furLength: 0.02,
    eyes: [
      { pos: EYE, radius: 0.036, iris: 0xb9c44a, yaw: 0.34 },
      { pos: [-EYE[0], EYE[1], EYE[2]], radius: 0.036, iris: 0xb9c44a, yaw: -0.34 },
    ],
    lid: 0x595d66,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.095,
    tailBones: TAIL.length - 1,
    dress: (rig, mats, hat) => dress(rig, mats, fit, prims, hat),
  };
}
