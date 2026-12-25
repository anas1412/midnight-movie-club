import type { Materials } from '../../render/materials/library';
import { fedora, onBrow, pressed, type Brow, type Fedora } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { BoneSpec, CharacterSpec } from '../spec';
import { along, mirror, whiskers } from './build';
import { cheeks, mouth, muzzle, pointedEars, snub, sockets } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Fox: "the detective". Lean, with a huge tail. Trench coat, fedora, a tie. */
const RUST = 0xb8643a, CREAM = 0xf1e3cc, SOCK = 0x3f2a1f;
const KHAKI = 0xb39a6c, SUIT = 0x43342a, SHIRT = 0xede0c4, HAT = 0x5a4030;

const HIP_Y = 0.6, KNEE_Y = 0.34, ANKLE_Y = 0.09, HIP_X = 0.09;
const SHOULDER: V3 = [0.17, 1.02, 0];

const TAIL: V3[] = [[0, 0.545, -0.05], [0, 0.45, -0.19], [0, 0.44, -0.35], [0, 0.52, -0.49], [0, 0.67, -0.57], [0, 0.83, -0.575]];
const TAILED = tailOf(TAIL, [0.03, 0.058, 0.088, 0.096, 0.074, 0.012], { color: RUST, fur: 1.5, rings: [{ at: 4.75, long: 0.2, color: CREAM }] });

function bones(): BoneSpec[] {
  const list: BoneSpec[] = [
    { name: 'root', parent: null, pos: [0, 0, 0] },
    { name: 'hips', parent: 'root', pos: [0, 0.62, 0] },
    { name: 'spine', parent: 'hips', pos: [0, 0.74, 0] },
    { name: 'chest', parent: 'spine', pos: [0, 0.9, 0] },
    { name: 'neck', parent: 'chest', pos: [0, 1.06, 0] },
    { name: 'head', parent: 'neck', pos: [0, 1.15, 0.005] },
  ];
  for (const [s, side] of [['L', 1], ['R', -1]] as const) {
    const sh = mirror(SHOULDER, side), elbow = along(sh, side, 0.23), wrist = along(elbow, side, 0.21);
    list.push(
      { name: `ear${s}`, parent: 'head', pos: [side * 0.115, 1.41, -0.04] },
      { name: `arm${s}`, parent: 'chest', pos: sh },
      { name: `fore${s}`, parent: `arm${s}`, pos: elbow },
      { name: `hand${s}`, parent: `fore${s}`, pos: wrist },
      { name: `thigh${s}`, parent: 'hips', pos: [side * HIP_X, HIP_Y, 0] },
      { name: `shin${s}`, parent: `thigh${s}`, pos: [side * HIP_X, KNEE_Y, 0] },
      { name: `foot${s}`, parent: `shin${s}`, pos: [side * HIP_X, ANKLE_Y, 0] },
    );
  }
  // The skirts of the coat hang on bones of their own (build.ts).
  list.push({ name: 'between', parent: 'hips', pos: [0, HIP_Y, 0] });
  for (const [s, side] of [['L', 1], ['R', -1]] as const) list.push({ name: `skirt${s}`, parent: 'hips', pos: [side * HIP_X, HIP_Y, 0] }, { name: `hem${s}`, parent: `skirt${s}`, pos: [side * HIP_X, KNEE_Y, 0] }, { name: `lap${s}`, parent: `thigh${s}`, pos: [side * HIP_X, HIP_Y, 0] }, { name: `drape${s}`, parent: `shin${s}`, pos: [side * HIP_X, KNEE_Y, 0] });
  for (let i = 0; i < 5; i++) list.push({ name: `tail${i}`, parent: i ? `tail${i - 1}` : 'hips', pos: TAIL[i] });
  return list;
}

const PAWS = paws({ shoulder: SHOULDER, upperArm: 0.23, foreArm: 0.21, hipX: HIP_X, ankleY: ANKLE_Y }, { hand: SOCK, foot: SOCK, wrist: 0.036, handR: 0.043, footR: 0.047, footLen: 0.128, fur: 0.2, fingers: 3, long: 1.55, thick: 0.27, toes: 4, pad: 0x4a3530, claws: 1.1 }, 0x100b09);

const EYE: V3 = [0.07, 1.332, 0.134], EYE_R = 0.031;

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', [0, 0.63, 0], [0.14, 0.1, 0.105], { color: RUST, fur: 0.6, k: 0.05 }),
    ellipsoid('belly', 'spine', [0, 0.78, 0.005], [0.13, 0.13, 0.1], { color: RUST, fur: 0.6, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.95, 0], [0.15, 0.13, 0.11], { color: RUST, fur: 0.7, k: 0.06 }),
    capsule('neck', 'neck', [0, 1.04, 0], [0, 1.17, 0.01], 0.065, 0.06, { color: CREAM, fur: 0.8, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.3, 0.015], [0.152, 0.135, 0.15], { color: RUST, fur: 0.4, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.302, 0.11], [0, 1.266, 0.262], 0.064, 0.026], pads: [[0.02, 1.25, 0.232], [0.026, 0.022, 0.042]], chin: [[0, 1.238, 0.12], [0, 1.23, 0.226], 0.036, 0.016], color: RUST, under: CREAM, fur: 0.14 }),
    ...cheeks({ at: [0.1, 1.255, 0.045], r: [0.075, 0.062, 0.075], color: CREAM, fur: 0.9, ruff: [[0.2, 1.195, -0.015], 0.045] }),
    ...pointedEars({ root: [0.1, 1.385, -0.02], tip: [0.16, 1.575, -0.035], r: [0.062, 0.008], open: 0.35, back: RUST, inside: CREAM, fur: 0.3 }),
    ...sockets({ eye: EYE, r: 0.031, dark: 0x4a2618, brow: { color: RUST, out: 0.006, up: 1.05 } }),
    ellipsoid('bib', 'head', [0, 1.14, 0.1], [0.11, 0.1, 0.09], { color: CREAM, fur: 0.9, paint: true }),
  ];
  p.push(...TAILED.prims);
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R';
    const sh = mirror(SHOULDER, side), elbow = along(sh, side, 0.23), wrist = along(elbow, side, 0.21);
    p.push(
      // The backs and tips of a fox's ears are black.
      ellipsoid(`earTip${s}`, `ear${s}`, [side * 0.154, 1.535, -0.062], [0.05, 0.075, 0.036], { color: SOCK, fur: 0.3, paint: true }),
      capsule(`arm${s}`, `arm${s}`, sh, elbow, 0.052, 0.043, { color: RUST, fur: 0.55, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, 0.043, 0.036, { color: RUST, fur: 0.5, k: 0.03 }),
      capsule(`thigh${s}`, `thigh${s}`, [side * HIP_X, HIP_Y, 0], [side * HIP_X, KNEE_Y, 0], 0.07, 0.052, { color: RUST, fur: 0.6, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [side * HIP_X, KNEE_Y, 0], [side * HIP_X, ANKLE_Y, 0], 0.052, 0.04, { color: RUST, fur: 0.5, k: 0.03 }),
    );
  }
  p.push(...PAWS.prims);
  return p;
}

/** An officer's trench coat, as worn on after the war: double-breasted and belted, to the knee, with straps, a rain flap and a cape over the shoulders. Under it a brown suit's trousers, a shirt and a tie. */
const GABARDINE: Fabric = { weave: 'worsted', color: KHAKI };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x38200f, sock: 0x3a2c22, cap: true },
  gloves: { color: 0x462c1a, shine: true },
  trousers: { cloth: { weave: 'worsted', color: SUIT }, turnUps: true },
  shirt: { cloth: { weave: 'poplin', color: SHIRT }, collar: 'turned', sleeves: 0, links: 0xc9a24a },
  jacket: { cloth: GABARDINE, facing: GABARDINE, lapels: 'notch', buttons: { count: 3, color: 0x3a2415 }, closes: 0.42, sleeves: 1, double: true, long: { hem: 0.27, at: 0.45, wide: 0.075 }, trench: { buckle: { weave: 'gold', color: 0x8a6a3c } } },
  neck: { kind: 'tie', cloth: { weave: 'satin', color: 0x6e1423, stripe: { color: 0xa8895a, gap: 0.021, width: 0.0024 } } },
};

/** The fedora. Forward of the ears, whose roots are as wide as the brim, and tipped to lie along the head; the brim is cut narrower where the ears stand. */
const FEDORA: Fedora = {
  crown: 0.075, deep: 0.088, z: 0.08, tip: 0.44, high: 0.08, from: 1.417,
  brim: (a) => { const f = Math.sin(a), side = Math.abs(Math.cos(a)); return 0.118 + 0.022 * Math.max(0, f) ** 1.5 - 0.016 * Math.exp(-(((f + 0.45) / 0.35) ** 2)) * side; },
};

/** Fedora, nose and whiskers: rigid pieces fixed to bones. */
function dress(rig: Rig, mats: Materials, fit: Brow, prims: Prim[]): void {
  const head = rig.bone('head'), headAt = rig.rest('head');
  fedora(head, headAt, fit, FEDORA, mats.felt(HAT), mats.felt(0x1f1713));

  snub(rig, [0, 1.272, 0.292], 0.021, 0x120c0a);
  mouth(rig, prims, { from: [0, 1.25, 0.175], nose: -0.06, part: 0.13, sag: 0.05, lift: 0.17, round: 1.35, out: 0.0035 });
  whiskers(rig, [0.034, 1.25, 0.232], 0.085, 0x2a1d18);
}

export function fox(): CharacterSpec {
  const prims = body(), fit = onBrow(prims, FEDORA, [EYE, mirror(EYE, -1)].map((at) => ({ at, r: EYE_R * 1.1 })));
  return {
    name: 'Fox',
    bones: bones(),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    // Nothing stands up through the brim; further down than its underside the coat is as long as ever.
    furMask: pressed(fit, 0.038, 0),
    furLength: 0.03,
    eyes: [
      { pos: EYE, radius: EYE_R, iris: 0xd9902a, yaw: 0.36 },
      { pos: mirror(EYE, -1), radius: EYE_R, iris: 0xd9902a, yaw: -0.36 },
    ],
    lid: 0x8f4a2a,
    legs: { thigh: HIP_Y - KNEE_Y, shin: KNEE_Y - ANKLE_Y, ankle: ANKLE_Y, hipWidth: HIP_X },
    seatRise: 0.1,
    tailBones: 5,
    dress: (rig, mats) => dress(rig, mats, fit, prims),
  };
}
