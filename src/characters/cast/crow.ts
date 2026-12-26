import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { brow, dome, oval, pressed, seat, type Brow } from './hats';
import { ARM_DROP, along, bipedBones, mirror, type Build } from './build';
import { bill } from './heads';
import { coverts, tailFan, type Fan } from './tails';
import { birdLimbs } from './paws';
import { ribbonBow } from './fittings';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Crow: "the undertaker". Sleek black feathers, wings for arms. Black frock coat, dove-grey waistcoat, a bowler in mourning crape. */
const INK = 0x2a2c3a, SLATE = 0x40455a, FACE = 0x5f6682, LEG = 0x4a4640;
const CHARCOAL = 0x33343a, STRIPE_GREY = 0x4c4d54, DOVE = 0x9a9ba2, BLACK = 0x131317;

/** Where the hat band sits, and the room it leaves for the feathers pressed under it. */
const BAND = 1.3, PAD = 0.006;

const TAIL: V3[] = [[0, 0.53, -0.06], [0, 0.475, -0.135], [0, 0.3, -0.34]];
const FAN: Fan = { root: [0, 0.505, -0.1], drop: 0.72, count: 9, long: 0.33, wide: 0.052, spread: 0.062, color: 0x101118, edge: 0x1a1d2b, step: 0.1 };
const B: Build = {
  hips: 0.58, spine: 0.7, chest: 0.86, neck: 1.0, head: [0, 1.09, 0.005],
  shoulder: [0.16, 0.97, 0], upperArm: 0.22, foreArm: 0.2,
  hipX: 0.085, hipY: 0.56, kneeY: 0.32, ankleY: 0.085,
  tail: TAIL, skirt: true,
};

const PAWS = birdLimbs(B, { wing: INK, tip: SLATE, leg: LEG, wrist: 0.045, fur: 0.4, owl: false, toe: 0.115 }, 0x1c1b18);

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', [0, 0.59, 0], [0.14, 0.1, 0.11], { color: INK, fur: 0.7, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.74, 0.015], [0.14, 0.13, 0.12], { color: INK, fur: 0.7, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.9, 0.025], [0.155, 0.14, 0.13], { color: INK, fur: 0.8, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.98, 0], [0, 1.11, 0.01], 0.07, 0.065, { color: INK, fur: 1, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.22, 0.015], [0.126, 0.127, 0.13], { color: INK, fur: 0.45, k: 0.04 }),
    // Bristles run forward from the face over the root of the bill.
    capsule('brow', 'head', [0, 1.215, 0.08], [0, 1.206, 0.168], 0.068, 0.036, { color: INK, fur: 0.4, k: 0.05 }),
    // Smooth swept-back feathers on the nape, and a paler throat so the head is not one dark mass.
    ellipsoid('nape', 'head', [0, 1.185, -0.07], [0.1, 0.1, 0.075], { color: SLATE, fur: 0.9, k: 0.05 }),
    ellipsoid('hackle', 'neck', [0, 1.1, 0.07], [0.085, 0.08, 0.06], { color: FACE, fur: 1.2, paint: true }),
    // The soft feathers over the root of the tail; its long ones are laid out from there (tails.ts).
    capsule('tail', 'tail0', [0, 0.53, -0.06], [0, 0.475, -0.135], 0.03, 0.02, { color: INK, fur: 0.9, k: 0.04 }),
    coverts(FAN, INK),
  ];
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R';
    const sh = mirror(B.shoulder, side), elbow = along(sh, side, B.upperArm), wrist = along(elbow, side, B.foreArm);
    const mid = along(elbow, side, B.foreArm * 0.36);
    p.push(
      ellipsoid(`face${s}`, 'head', [side * 0.085, 1.245, 0.11], [0.065, 0.055, 0.06], { color: FACE, fur: 0.5, paint: true }),
      capsule(`arm${s}`, `arm${s}`, sh, elbow, 0.055, 0.05, { color: INK, fur: 0.8, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, 0.05, 0.045, { color: INK, fur: 0.9, k: 0.03 }),
      // Flight feathers hang under the forearm; the wing tip stands in for a hand.
      ellipsoid(`quill${s}`, `fore${s}`, [mid[0], mid[1] - 0.045, mid[2] - 0.01], [0.08, 0.046, 0.032], { color: INK, fur: 1.2, k: 0.03, rot: [0, 0, -side * ARM_DROP] }),
      capsule(`thigh${s}`, `thigh${s}`, [side * B.hipX, B.hipY, 0], [side * B.hipX, B.kneeY, 0], 0.068, 0.045, { color: INK, fur: 0.8, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [side * B.hipX, B.kneeY, 0], [side * B.hipX, B.ankleY, 0], 0.045, 0.032, { color: LEG, fur: 0, k: 0.03 }),
    );
  }
  p.push(...PAWS.prims);
  return p;
}

/** What an undertaker went on wearing when everyone else had given it up: a double-breasted frock coat faced with silk, striped trousers, a grey waistcoat and a black tie. A white flower, and a pearl pin. */
const SILK: Fabric = { weave: 'satin', color: BLACK };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x121215, sock: 0x18181c, cap: true },
  gloves: { color: 0x6d6e76 },
  trousers: { cloth: { weave: 'worsted', color: STRIPE_GREY, stripe: { color: 0x9a9ba3, gap: 0.011, width: 0.0018 } } },
  shirt: { cloth: { weave: 'poplin', color: 0xe9e6de }, collar: 'wing', sleeves: 0, links: 0xd9d9de },
  waistcoat: { cloth: { weave: 'flannel', color: DOVE }, back: { weave: 'satin', color: 0x2a2a30 }, buttons: { count: 5, color: 0xe6e2d8 }, closes: 0.5 },
  jacket: { cloth: { weave: 'worsted', color: CHARCOAL }, facing: SILK, lapels: 'peak', buttons: { count: 3, color: BLACK }, closes: 0.16, sleeves: 0.98, double: true, long: { hem: 0.25, at: 0.45, wide: 0.06 }, flower: { weave: 'poplin', color: 0xf3efe6 } },
  neck: { kind: 'tie', cloth: SILK, pin: 0xf4ead6 },
};

/** Bowler hat and beak. */
function dress(rig: Rig, mats: Materials, fit: Brow, worn?: Hat | null): void {
  const head = rig.bone('head'), h = rig.rest('head');
  if (worn) worn.put(rig, mats);
  else if (worn === undefined) {
    const felt = mats.felt(0x1d1d22);
    // A bowler the size of the head it sits on: curled brim, straight band, round crown.
    const hat = seat(head, h, fit);
    hat.rotation.set(-0.04, 0, 0.05);
    oval(hat, fit, [[1, 0], [1.34, -0.003], [1.42, 0.006], [1.4, 0.019], [1.33, 0.011], [1.02, 0.012], [1.02, 0.046], ...dome(1.02, 0.046, 0.068)], felt, PAD);
    // A deep band of crape for mourning, tied on the left. Matt, and paler than the felt, or it would not be seen at all.
    const crape = mats.felt(0x4b4b55);
    oval(hat, fit, [[1.03, 0.013], [1.034, 0.03], [1.028, 0.052]], crape, PAD);
    ribbonBow(hat, crape, { x: fit.rx * 1.034 + PAD, y: 0.032, z: 0, ry: Math.PI / 2 }, 0.034, 0.066);
  }
  tailFan(rig, FAN);
  bill(rig, { at: [0, 1.198, 0.142], long: 0.17, wide: 0.05, deep: 0.044, hook: 0.02, pitch: 0.03, color: 0x17171c, low: 0.027 });
}

export function crow(): CharacterSpec {
  const prims = body(), fit = brow(prims, BAND);
  return {
    name: 'Crow',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furMask: pressed(fit, fit.rx * 0.42),
    furLength: 0.02,
    eyes: [
      { pos: [0.074, 1.242, 0.108], radius: 0.029, iris: 0x6b4a2a, yaw: 0.55 },
      { pos: [-0.074, 1.242, 0.108], radius: 0.029, iris: 0x6b4a2a, yaw: -0.55 },
    ],
    lid: 0x24252c,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.1,
    tailBones: 1,
    dress: (rig, mats, hat) => dress(rig, mats, fit, hat),
  };
}
