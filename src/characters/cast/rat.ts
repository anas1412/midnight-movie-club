import { Group, MeshStandardMaterial, SphereGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { drape, flattened, type SoftFit } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { along, bipedBones, mirror, whiskers, type Build } from './build';
import { cheeks, mouth, muzzle, roundEars, snub, teeth } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import { softHat } from './fittings';
import type { Wear } from '../tailoring/wear';

/** The Rat: "the bookie". Small and quick. Flat cap, waistcoat, shirt sleeves. */
const GREY = 0x7d6c5f, CREAM = 0xdccfbb, PINK = 0xd7a096;
const CHARCOAL = 0x2f3a33, SHIRT = 0xe8dcc3, OXBLOOD = 0x6e1423;

const TAIL: V3[] = [[0, 0.455, -0.065], [0, 0.37, -0.165], [0, 0.25, -0.265], [0, 0.145, -0.385], [0, 0.09, -0.525], [0, 0.085, -0.665], [0, 0.135, -0.785]];
const TAILED = tailOf(TAIL, [0.026, 0.0235, 0.02, 0.0165, 0.013, 0.0095, 0.0045], { color: PINK, fur: 0.02 });
const B: Build = {
  hips: 0.49, spine: 0.59, chest: 0.72, neck: 0.85, head: [0, 0.925, 0.005],
  shoulder: [0.135, 0.82, 0], upperArm: 0.185, foreArm: 0.17,
  hipX: 0.075, hipY: 0.47, kneeY: 0.27, ankleY: 0.075,
  ear: [0.115, 1.12, -0.02], tail: TAIL,
};
const BELLY: { c: V3; r: V3 } = { c: [0, 0.62, 0.01], r: [0.13, 0.125, 0.115] };

const PAWS = paws(B, { hand: PINK, foot: PINK, wrist: 0.032, handR: 0.036, footR: 0.04, footLen: 0.118, fur: 0.05, fingers: 4, long: 1.75, thick: 0.205, toes: 5, pad: 0xe3b1a8, claws: 0.9 }, 0xb98f82);

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', [0, 0.5, 0], [0.125, 0.09, 0.1], { color: GREY, fur: 0.6, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { color: GREY, fur: 0.6, k: 0.06 }),
    ellipsoid('chest', 'chest', [0, 0.76, 0], [0.125, 0.11, 0.1], { color: GREY, fur: 0.7, k: 0.06 }),
    capsule('neck', 'neck', [0, 0.84, 0], [0, 0.94, 0.01], 0.058, 0.055, { color: CREAM, fur: 0.7, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.05, 0.015], [0.13, 0.12, 0.13], { color: GREY, fur: 0.45, k: 0.04 }),
    ...muzzle({ bridge: [[0, 1.05, 0.1], [0, 1.026, 0.236], 0.06, 0.023], pads: [[0.018, 1.01, 0.212], [0.026, 0.021, 0.038]], chin: [[0, 0.996, 0.1], [0, 0.99, 0.19], 0.032, 0.013], color: GREY, under: CREAM, fur: 0.12 }),
    ...cheeks({ at: [0.085, 1.01, 0.05], r: [0.062, 0.05, 0.072], color: GREY, fur: 0.6 }),
    // Thin, round and nearly bare: a rat's ears are what is seen first.
    ...roundEars({ at: [0.146, 1.158, -0.018], r: 0.07, tall: 0.074, thick: 0.02, open: 0.5, lean: 0.3, back: GREY, inside: PINK, fur: 0.12, furIn: 0.03 }),
    ellipsoid('bib', 'head', [0, 0.92, 0.09], [0.09, 0.08, 0.08], { color: CREAM, fur: 0.8, paint: true }),
  ];
  p.push(...TAILED.prims);
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R';
    const sh = mirror(B.shoulder, side), elbow = along(sh, side, B.upperArm), wrist = along(elbow, side, B.foreArm);
    p.push(
      capsule(`arm${s}`, `arm${s}`, sh, elbow, 0.045, 0.038, { color: GREY, fur: 0.5, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, 0.038, 0.032, { color: GREY, fur: 0.45, k: 0.03 }),
      capsule(`thigh${s}`, `thigh${s}`, [side * B.hipX, B.hipY, 0], [side * B.hipX, B.kneeY, 0], 0.062, 0.046, { color: GREY, fur: 0.6, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [side * B.hipX, B.kneeY, 0], [side * B.hipX, B.ankleY, 0], 0.046, 0.036, { color: GREY, fur: 0.45, k: 0.03 }),
    );
  }
  p.push(...PAWS.prims);
  return p;
}

/** Shirtsleeves, a waistcoat, and a tie tucked into it. */
const WEAR: Wear = {
  shoes: { kind: 'boot', color: 0x302118, sock: 0x4d4a42, sole: 0x17110d },
  gloves: { color: 0x3b2a1e, shine: true },
  trousers: { cloth: { weave: 'worsted', color: CHARCOAL }, turnUps: true },
  shirt: { cloth: { weave: 'poplin', color: SHIRT }, collar: 'turned', sleeves: 1, cuffs: 'buttoned' },
  waistcoat: { cloth: { weave: 'flannel', color: OXBLOOD }, back: { weave: 'satin', color: 0x2c1218 }, buttons: { count: 5, color: 0xc9a24a }, closes: 0.3, chain: 'single' },
  neck: { kind: 'tie', cloth: { weave: 'satin', color: 0x2b4a3c, stripe: { color: 0xc7a866, gap: 0.016, width: 0.002 } } },
};

/** Flat cap, nose, teeth and whiskers. */
function dress(rig: Rig, mats: Materials, fit: SoftFit, prims: Prim[], hat?: Hat | null): void {
  const head = rig.bone('head'), h = rig.rest('head');
  if (hat) hat.put(rig, mats);
  else if (hat === undefined) {
    // Herringbone tweed in eight wedges, gathered to a button, its front sewn down to a stiff peak.
    const weave = mats.maps('herringbone'), tweed = new MeshStandardMaterial({ color: 0x8a7550, map: weave.map, normalMap: weave.normalMap, roughnessMap: weave.roughnessMap });
    const cap = new Group(), made = softHat(fit, { high: 0.03, panels: 8, tile: 0.062, peak: { reach: 0.062, arc: 1.1, droop: 0.012 } }), [x, y, z] = made.top;
    cap.position.set(fit.x - h.x, fit.y - h.y, fit.z - h.z);
    add(cap, made.crown, tweed);
    add(cap, made.peak!, tweed);
    add(cap, new SphereGeometry(0.0085, 14, 8), tweed, { x, y: y + 0.001, z }).scale.y = 0.55;
    head.add(cap);
  }
  snub(rig, [0, 1.03, 0.26], 0.0155, 0xc97f80, 1.15);
  mouth(rig, prims, { from: [0, 1.008, 0.15], nose: -0.08, part: 0.12, sag: 0.04, lift: 0.2, round: 1.3, out: 0.0025 });
  teeth(rig, [0, 0.992, 0.236], 0.0105, 0.02, mats.paper);
  whiskers(rig, [0.034, 1.012, 0.214], 0.11);
}

export function rat(): CharacterSpec {
  const prims = body(), fit = drape(prims, 0, 0.036, 0.08, (a) => 0.104 + 0.003 * Math.sin(a));
  return {
    name: 'Rat',
    bones: bipedBones(B),
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furMask: flattened(fit),
    furLength: 0.022,
    eyes: [
      { pos: [0.062, 1.075, 0.128], radius: 0.026, iris: 0x2a1a14, yaw: 0.4 },
      { pos: [-0.062, 1.075, 0.128], radius: 0.026, iris: 0x2a1a14, yaw: -0.4 },
    ],
    lid: 0x65564b,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.09,
    tailBones: TAIL.length - 1,
    dress: (rig, mats, hat) => dress(rig, mats, fit, prims, hat),
  };
}
