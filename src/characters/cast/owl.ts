import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { along, bipedBones, mirror, type Build, type LimbLook, type Part } from './build';
import { bill } from './heads';
import { coverts, tailFan, type Fan } from './tails';
import { birdLimbs } from './paws';
import { monocle } from './fittings';
import type { Wear } from '../tailoring/wear';

/** The Owl: "the critic". Round and short, wings for arms. Tweed jacket, mustard bow tie, monocle. */
const TAWNY = 0x8a6a45, BARK = 0x5a4530, DISC = 0xe6d7b8, CLAW = 0x6b6250;
const TWEED = 0x7d7650, SHIRT = 0xede0c4, UMBER = 0x3d2f24, MUSTARD = 0xc49a2e;

const TAIL: V3[] = [[0, 0.44, -0.07], [0, 0.375, -0.145], [0, 0.23, -0.26]];
const FAN: Fan = { root: [0, 0.41, -0.11], drop: 0.88, count: 9, long: 0.235, wide: 0.056, spread: 0.085, color: 0x5c4426, edge: 0x6e5534, bars: 0x24180d, step: 0.14 };
const B: Build = {
  hips: 0.5, spine: 0.62, chest: 0.78, neck: 0.92, head: [0, 0.98, 0.005],
  shoulder: [0.175, 0.88, 0], upperArm: 0.19, foreArm: 0.17,
  hipX: 0.09, hipY: 0.48, kneeY: 0.27, ankleY: 0.075,
  ear: [0.11, 1.25, -0.01], tail: TAIL,
};
const LOOK: LimbLook = { color: TAWNY, arm: [0.058, 0.052, 0.046], leg: [0.075, 0.048, 0.032], fur: 0.9 };
const HIPS: Part = { c: [0, 0.52, 0], r: [0.16, 0.11, 0.13] };
const BELLY: Part = { c: [0, 0.66, 0.02], r: [0.175, 0.15, 0.15] };
const CHEST: Part = { c: [0, 0.82, 0.015], r: [0.17, 0.13, 0.135] };

const PAWS = birdLimbs(B, { wing: TAWNY, tip: BARK, leg: CLAW, wrist: LOOK.arm[2], fur: 0.4, owl: true, toe: 0.11 }, 0x2a251d);

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { color: TAWNY, fur: 0.8, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: DISC, fur: 0.8, k: 0.06 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { color: TAWNY, fur: 0.9, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.9, 0], [0, 0.99, 0.01], 0.105, 0.1, { color: TAWNY, fur: 1, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.13, 0.015], [0.178, 0.162, 0.155], { color: TAWNY, fur: 0.6, k: 0.04 }),
    // The white throat.
    ellipsoid('throat', 'head', [0, 1.005, 0.12], [0.085, 0.035, 0.06], { color: 0xf0e8d8, fur: 0.8, paint: true }),
    // The soft feathers over the root of the tail; its long ones are laid out from there (tails.ts).
    capsule('tail', 'tail0', [0, 0.44, -0.07], [0, 0.375, -0.145], 0.03, 0.02, { color: TAWNY, fur: 0.9, k: 0.04 }),
    coverts(FAN, TAWNY),
  ];
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R', x = side * B.hipX;
    const sh = mirror(B.shoulder, side), elbow = along(sh, side, B.upperArm), wrist = along(elbow, side, B.foreArm);
    p.push(
      // Each eye sits in a dish of stiff pale feathers with a dark rim: what makes it an owl.
      ellipsoid(`rim${s}`, 'head', [side * 0.082, 1.135, 0.118], [0.103, 0.11, 0.055], { color: 0x3f2f20, fur: 0.3, k: 0.03, rot: [0, side * 0.32, 0] }),
      ellipsoid(`disc${s}`, 'head', [side * 0.089, 1.133, 0.176], [0.079, 0.085, 0.03], { color: DISC, fur: 0.22, k: 0.012, carve: true, rot: [0, side * 0.32, 0] }),
      ellipsoid(`brow${s}`, 'head', [side * 0.05, 1.212, 0.15], [0.058, 0.013, 0.05], { color: 0xf0e8d8, fur: 0.4, paint: true, rot: [0, 0, side * 0.5] }),
      capsule(`tuft${s}`, `ear${s}`, [side * 0.105, 1.245, 0.005], [side * 0.172, 1.37, -0.02], 0.042, 0.007, { color: BARK, fur: 0.9, k: 0.03 }),
      capsule(`arm${s}`, `arm${s}`, sh, elbow, LOOK.arm[0], LOOK.arm[1], { color: TAWNY, fur: 0.9, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, LOOK.arm[1], LOOK.arm[2], { color: TAWNY, fur: 0.9, k: 0.03 }),
      capsule(`thigh${s}`, `thigh${s}`, [x, B.hipY, 0], [x, B.kneeY, 0], LOOK.leg[0], LOOK.leg[1], { color: TAWNY, fur: 0.9, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [x, B.kneeY, 0], [x, B.ankleY, 0], LOOK.leg[1], LOOK.leg[2], { color: CLAW, fur: 0, k: 0.03 }),
    );
  }
  p.push(...PAWS.prims);
  return p;
}

/** A critic's herringbone tweed, cut short in the sleeve for a wing. */
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x472a14, sock: 0x5b5a38, cap: true },
  gloves: { color: 0x38261a, shine: true },
  trousers: { cloth: { weave: 'flannel', color: UMBER }, turnUps: true },
  shirt: { cloth: { weave: 'poplin', color: SHIRT }, collar: 'turned', sleeves: 0, links: 0x4a3320 },
  jacket: { cloth: { weave: 'herringbone', color: TWEED }, facing: { weave: 'herringbone', color: TWEED }, lapels: 'notch', buttons: { count: 2, color: 0x4a3320 }, closes: 0.16, sleeves: 0.98, pockets: 'patch', elbows: { weave: 'flannel', color: 0x5a3d26 } },
  neck: { kind: 'bow', cloth: { weave: 'satin', color: MUSTARD } },
};

/** Hooked beak, monocle on a chain, bow tie and claws. */
function dress(rig: Rig, mats: Materials, hat?: Hat | null, plain = false): void {
  hat?.put(rig, mats);
  const head = rig.bone('head'), h = rig.rest('head');
  tailFan(rig, FAN);
  bill(rig, { at: [0, 1.118, 0.15], long: 0.072, wide: 0.021, deep: 0.026, hook: 0.03, pitch: 0.85, color: 0x4b453e, low: 0.012 });
  // The eyeglass over the left eye; its silk cord goes back round the head and is lost in the ear tuft.
  if (!plain) monocle(head, mats.brass, mats.felt(0x15120f), [0.078, 1.145 - h.y, 0.2 - h.z], 0.049, 0.14, [[0.128, 1.121 - h.y, 0.19 - h.z], [0.158, 1.06 - h.y, 0.16 - h.z], [0.196, 1.065 - h.y, 0.08 - h.z], [0.206, 1.14 - h.y, 0.0 - h.z], [0.17, 1.24 - h.y, -0.015 - h.z], [0.13, 1.27 - h.y, -0.015 - h.z]]);
}

export function owl(): CharacterSpec {
  return {
    name: 'Owl',
    bones: bipedBones(B),
    body: body(),
    wear: WEAR,
    paws: PAWS,
    furLength: 0.024,
    eyes: [
      { pos: [0.078, 1.145, 0.15], radius: 0.043, iris: 0xe0a020, yaw: 0.14 },
      { pos: [-0.078, 1.145, 0.15], radius: 0.043, iris: 0xe0a020, yaw: -0.14 },
    ],
    lid: 0xb9a780,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.1,
    tailBones: 1,
    dress,
  };
}
