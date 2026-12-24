import { CylinderGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pressed, seat, type Brow } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, fieldAt, type Prim, type V3 } from '../sdf';
import type { BoneSpec, CharacterSpec } from '../spec';
import { along, mirror, whiskers } from './build';
import { cheeks, mouth, muzzle, pointedEars, snub, sockets } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import { ribbonBow, surface } from './fittings';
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

/**
 * The fedora: how far out its crown is, and where its middle is. Forward of the ears, whose roots are as wide as
 * the brim, and tipped to lie along the head. The brim is snapped down in front and turned up behind, and cut
 * narrower where the ears stand.
 */
const FEDORA = { crown: 0.075, deep: 0.088, z: 0.08, tip: 0.44, high: 0.08 };
/** How far out the brim goes at an angle from the wearer's left by the front, and how high its edge is there. */
const brimAt = (a: number): number => { const f = Math.sin(a), side = Math.abs(Math.cos(a)); return 0.118 + 0.022 * Math.max(0, f) ** 1.5 - 0.016 * Math.exp(-(((f + 0.45) / 0.35) ** 2)) * side; };
const curl = (a: number, k: number): number => { const f = Math.sin(a); return k * k * (0.020 * Math.max(0, -f) ** 0.7 + 0.007 * Math.abs(Math.cos(a)) ** 3 - 0.007 * Math.max(0, f) ** 2); };

/**
 * Where the fedora comes to rest. Its brim is held up by the highest thing under it, wherever that is: the brows,
 * the lids over the eyes, the slope up to the ears. What is inside the crown goes up into the crown.
 */
function rest(prims: Prim[]): Brow {
  const { crown, deep, z, tip } = FEDORA, up = Math.cos(tip), out = Math.sin(tip), from = 1.417;
  const face = { prims: prims.filter((p) => /^(head|ear)/.test(p.bone) && !p.paint) };
  const solid = (px: number, py: number, pz: number): boolean => fieldAt(face, px, py, pz) <= 0 || Math.hypot(Math.abs(px) - EYE[0], py - EYE[1], pz - EYE[2]) <= EYE_R * 1.1;
  let high = -0.06;
  for (let k = 0; k <= 1; k += 0.2) for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, x = Math.cos(a), q = Math.sin(a), far = brimAt(a), px = x * (crown + (far - crown) * k), pz = q * (deep + (far + deep - crown - deep) * k), lift = curl(a, k);
    // Down the hat's own upright, from over the head, no further than what is already known to hold it.
    for (let h = 0.1; h > high; h -= 0.0005) if (solid(px, from + (h + lift) * up - pz * out, z + (h + lift) * out + pz * up)) { high = h; break; }
  }
  high += 0.0015;
  return { x: 0, y: from + high * up, z: z + high * out, rx: crown, rz: deep, tip };
}

/** Fedora, nose and whiskers: rigid pieces fixed to bones. */
function dress(rig: Rig, mats: Materials, fit: Brow, prims: Prim[]): void {
  const head = rig.bone('head'), headAt = rig.rest('head');
  const hat = seat(head, headAt, fit), felt = mats.felt(HAT), ribbon = mats.felt(0x1f1713), { crown, deep, high } = FEDORA, TAU = Math.PI * 2;
  // The crown: straight up from the band, pinched at both sides of the front, and creased along the top from front to back.
  add(hat, surface(26, 72, (r, c) => {
    const a = c * TAU, x = Math.cos(a), z = Math.sin(a), t = Math.max(0, (r - 0.6) / 0.4), side = Math.min(1, r / 0.6);
    const taper = 1 - 0.1 * side ** 1.4, wide = taper * Math.cos(t * Math.PI / 2) ** 0.55;
    const pinch = Math.exp(-(((Math.abs(x) - 0.62) / 0.3) ** 2)) * Math.max(0, z) * Math.exp(-(((r - 0.55) / 0.2) ** 2)) * 0.2;
    const px = x * crown * wide * (1 - pinch), pz = z * deep * wide * (1 - pinch * 0.35);
    const top = high * (0.86 + 0.14 * Math.sin(Math.min(1, t) * Math.PI / 2)) , lean = 0.1 * pz;
    const crease = 0.027 * Math.exp(-((px / 0.021) ** 2)) * Math.max(0, 1 - (pz / (deep * 0.98)) ** 2) ** 0.5 * Math.min(1, t * 1.6);
    return [px, (side < 1 ? high * 0.86 * side : top) + lean * Math.min(1, side) - crease, pz];
  }, true), felt);
  // The brim, over the edge and back underneath.
  add(hat, surface(18, 72, (r, c) => {
    const a = c * TAU, x = Math.cos(a), z = Math.sin(a), far = brimAt(a), v = r * 2, k = Math.sin((v <= 1 ? v : 2 - v) * Math.PI / 2), thick = 0.0022 * Math.sqrt(Math.max(0, 1 - k ** 8)) * (v <= 1 ? 1 : -1);
    return [x * (crown * 0.985 + (far - crown) * k), 0.0022 + curl(a, k) + thick, z * (deep * 0.985 + (far - crown) * k)];
  }, true), felt);
  // The ribbon, and the sweatband inside, that the head goes up into: it closes the space where the head falls away from the brim.
  add(hat, surface(4, 72, (r, c) => { const a = c * TAU, y = 0.004 + r * 0.025; return [Math.cos(a) * (crown * (1 - 0.1 * (y / (high * 0.86)) ** 1.4) + 0.0012), y + 0.1 * Math.sin(a) * deep * (y / (high * 0.86)), Math.sin(a) * (deep * (1 - 0.1 * (y / (high * 0.86)) ** 1.4) + 0.0012)]; }, true), ribbon);
  add(hat, new CylinderGeometry(1, 0.985, 0.028, 40, 1, true), ribbon, { y: -0.013 }).scale.set(crown - 0.003, 1, deep - 0.003);
  ribbonBow(hat, ribbon, { x: crown + 0.0005, y: 0.0165, z: 0, ry: Math.PI / 2 }, 0.024, 0.05);

  snub(rig, [0, 1.272, 0.292], 0.021, 0x120c0a);
  mouth(rig, prims, { from: [0, 1.25, 0.175], nose: -0.06, part: 0.13, sag: 0.05, lift: 0.17, round: 1.35, out: 0.0035 });
  whiskers(rig, [0.034, 1.25, 0.232], 0.085, 0x2a1d18);
}

export function fox(): CharacterSpec {
  const prims = body(), fit = rest(prims);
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
