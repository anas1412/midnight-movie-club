import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { bipedBones, limbs, type Build, type LimbLook } from './build';
import { cheeks, mouth, muzzle, nostrils, roundEars, sockets } from './heads';
import { CAME_IN, HATS } from './millinery';
import { paws } from './paws';
import { tailOf } from './tails';
import type { Fabric, Wear } from '../tailoring/wear';

const COCOA = 0x5f3d28, FACE = 0xe3bd92, SKIN = 0xb98560, NOSE = 0xba8761;
const TAIL: V3[] = [[0, 0.5, -0.06], [0, 0.42, -0.17], [0, 0.35, -0.28], [0, 0.37, -0.4], [0, 0.47, -0.47], [0, 0.58, -0.45], [0, 0.63, -0.37], [0, 0.58, -0.31]];
const TAILED = tailOf(TAIL, [0.026, 0.025, 0.024, 0.023, 0.022, 0.021, 0.02, 0.016], { color: COCOA, fur: 0.5 });
const B: Build = {
  hips: 0.52, spine: 0.63, chest: 0.78, neck: 0.92, head: [0, 1.0, 0.005],
  shoulder: [0.155, 0.88, 0], upperArm: 0.2, foreArm: 0.19,
  hipX: 0.088, hipY: 0.5, kneeY: 0.28, ankleY: 0.08,
  ear: [0.145, 1.165, -0.01], tail: TAIL,
};
const LOOK: LimbLook = { color: COCOA, arm: [0.053, 0.045, 0.038], leg: [0.075, 0.056, 0.042], fur: 0.6 };
const PAWS = paws(B, { hand: SKIN, foot: SKIN, wrist: LOOK.arm[2], handR: 0.042, footR: 0.047, footLen: 0.13, fur: 0.08, fingers: 4, long: 1.65, thick: 0.21, toes: 5, pad: 0xd3a07c });
const EYE: V3 = [0.062, 1.165, 0.134];

function body(): Prim[] {
  return [
    ellipsoid('hips', 'hips', [0, 0.54, 0], [0.145, 0.102, 0.12], { color: COCOA, fur: 0.65, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.67, 0.012], [0.148, 0.135, 0.128], { color: COCOA, fur: 0.65, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.82, 0.005], [0.15, 0.122, 0.116], { color: COCOA, fur: 0.7, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.9, 0], [0, 1.02, 0.01], 0.068, 0.066, { color: COCOA, fur: 0.8, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.155, 0.01], [0.148, 0.137, 0.143], { color: COCOA, fur: 0.5, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.11, 0.1], [0, 1.1, 0.168], 0.062, 0.046], pads: [[0.032, 1.078, 0.165], [0.046, 0.036, 0.046]], chin: [[0, 1.056, 0.09], [0, 1.052, 0.15], 0.054, 0.042], color: FACE, under: FACE, fur: 0.12 }),
    ellipsoid('nose', 'head', [0, 1.124, 0.198], [0.027, 0.017, 0.024], { color: NOSE, fur: 0, k: 0.012 }),
    ...cheeks({ at: [0.094, 1.088, 0.03], r: [0.07, 0.064, 0.078], color: COCOA, fur: 0.8 }),
    ...roundEars({ at: [0.172, 1.17, -0.012], r: 0.05, tall: 0.056, thick: 0.027, open: 0.45, lean: 0.12, back: COCOA, inside: FACE, fur: 0.25, furIn: 0.04 }),
    ...sockets({ eye: EYE, r: 0.026, dark: 0x8a5d3f }),
    ...[1, -1].flatMap((s) => [
      ellipsoid(`lobe${s}`, 'head', [s * 0.055, 1.178, 0.14], [0.053, 0.052, 0.05], { color: FACE, fur: 0.12, paint: true }),
      ellipsoid(`apple${s}`, 'head', [s * 0.06, 1.105, 0.125], [0.05, 0.04, 0.05], { color: FACE, fur: 0.2, paint: true }),
    ]),
    ...limbs(B, LOOK), ...PAWS.prims, ...TAILED.prims,
  ];
}

const BRASS = 0xd0a040, SATIN: Fabric = { weave: 'satin', color: 0x101014 }, WHITE: Fabric = { weave: 'poplin', color: 0xece8de }, BRAID: Fabric = { weave: 'satin', color: 0xc9a045 };
const BELLHOP: Wear = {
  shoes: { kind: 'laced', color: 0x0d0d10, sock: 0x131316, shine: true }, gloves: { color: 0xcfcabf }, trousers: { cloth: { weave: 'worsted', color: 0x17161c }, braid: BRAID },
  shirt: { cloth: WHITE, collar: 'wing', sleeves: 0 }, neck: { kind: 'bow', cloth: SATIN },
  jacket: { cloth: { weave: 'flannel', color: 0x8c1420 }, facing: { weave: 'satin', color: 0x5a0c16 }, lapels: 'peak', buttons: { count: 4, color: BRASS }, closes: 0.76, sleeves: 0.98, double: true, cuffs: BRAID, piping: { weave: 'gold', color: BRASS } },
};

function dress(rig: Rig, mats: Materials, prims: Prim[], hat: Hat | null): void {
  hat?.put(rig, mats);
  nostrils(rig, prims, { at: [0.0125, 1.117, 0.21], r: 0.0058, lean: 0.55, color: 0x2e1a14 });
  mouth(rig, prims, { from: [0, 1.085, 0.12], nose: null, part: 0.17, sag: 0.05, lift: 0.24, round: 0.95, out: 0.0035 });
}

export function monkey(): CharacterSpec {
  const prims = body();
  const spec: CharacterSpec = {
    name: 'Monkey',
    bones: bipedBones(B),
    body: prims,
    wear: BELLHOP,
    paws: PAWS,
    furLength: 0.028,
    eyes: [1, -1].map((side) => ({ pos: [side * EYE[0], EYE[1], EYE[2]] as V3, radius: 0.028, iris: 0x4a2c18, yaw: side * 0.28 })),
    lid: 0xa57a58,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.095,
    tailBones: TAIL.length - 1,
  }, own = HATS.find((h) => h.name === CAME_IN.Monkey)!.make(spec);
  return { ...spec, furMask: own.mask, dress: (rig, mats, worn) => dress(rig, mats, prims, worn === undefined ? own : worn) };
}
