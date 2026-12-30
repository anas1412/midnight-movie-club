import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, type Prim, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { ARM_DROP, along, bipedBones, mirror, type Build } from './build';
import { bill } from './heads';
import { coverts, tailFan, type Fan } from './tails';
import { birdLimbs, type Paws } from './paws';
import { HATS } from './millinery';
import { SILVER, type Fabric, type Wear } from '../tailoring/wear';

const COAL = 0x1b1a1e, SNOW = 0xf4f1ea, WEB = 0xd2693a;

const TAIL: V3[] = [[0, 0.31, -0.12], [0, 0.25, -0.185], [0, 0.15, -0.26]];
const FAN: Fan = { root: [0, 0.275, -0.155], drop: 0.95, count: 7, long: 0.15, wide: 0.04, spread: 0.1, color: 0x14161c, edge: 0x262c36, step: 0.16 };
const B: Build = {
  hips: 0.36, spine: 0.45, chest: 0.66, neck: 0.83, head: [0, 0.875, 0.005],
  shoulder: [0.15, 0.775, 0], upperArm: 0.2, foreArm: 0.185,
  hipX: 0.086, hipY: 0.34, kneeY: 0.19, ankleY: 0.066,
  tail: TAIL, skirt: true, cape: true,
};

function webbed(): Paws {
  const made = birdLimbs(B, { wing: COAL, tip: COAL, leg: WEB, wrist: 0.042, fur: 0.25, owl: false, toe: 0.12 }, 0x2a1f18);
  const webs: Prim[] = [];
  for (const [s, side] of [['L', 1], ['R', -1]] as const) for (const yaw of [-0.26, 0.26]) {
    const a = side * yaw, d = 0.064;
    webs.push(ellipsoid(`web${yaw > 0 ? 1 : 0}${s}`, `foot${s}`, [side * B.hipX + Math.sin(a) * d, 0.012, Math.cos(a) * d], [0.026, 0.007, 0.054], { color: WEB, fur: 0, fine: true, k: 0.01, rot: [0, a, 0] }));
  }
  return { ...made, prims: [...made.prims, ...webs] };
}
const PAWS = webbed();

function body(): Prim[] {
  const p: Prim[] = [
    ellipsoid('hips', 'hips', [0, 0.385, 0], [0.168, 0.12, 0.15], { color: COAL, fur: 0.5, k: 0.06 }),
    ellipsoid('belly', 'spine', [0, 0.53, 0.025], [0.182, 0.175, 0.165], { color: COAL, fur: 0.5, k: 0.07 }),
    ellipsoid('chest', 'chest', [0, 0.705, 0.02], [0.153, 0.14, 0.138], { color: COAL, fur: 0.5, k: 0.07 }),
    ellipsoid('bib', 'spine', [0, 0.52, 0.12], [0.155, 0.27, 0.12], { color: SNOW, fur: 0.5, paint: true }),
    ellipsoid('breast', 'chest', [0, 0.8, 0.09], [0.115, 0.1, 0.085], { color: SNOW, fur: 0.5, paint: true }),
    capsule('neck', 'neck', [0, 0.82, 0], [0, 0.905, 0.008], 0.09, 0.088, { color: COAL, fur: 0.5, k: 0.05 }),
    ellipsoid('skull', 'head', [0, 1.002, 0.012], [0.13, 0.126, 0.132], { color: COAL, fur: 0.35, k: 0.04 }),
    capsule('brow', 'head', [0, 1.007, 0.075], [0, 0.992, 0.122], 0.07, 0.036, { color: COAL, fur: 0.3, k: 0.05 }),
    ellipsoid('throat', 'neck', [0, 0.865, 0.05], [0.094, 0.03, 0.07], { color: SNOW, fur: 0.5, paint: true }),
    ellipsoid('stripe', 'head', [0, 1.045, 0.1], [0.036, 0.055, 0.06], { color: COAL, fur: 0.3, paint: true }),
    ellipsoid('bonnet', 'head', [0, 1.12, 0.012], [0.08, 0.022, 0.011], { color: SNOW, fur: 0.35, paint: true }),
    capsule('tail', 'tail0', [0, 0.32, -0.11], [0, 0.26, -0.175], 0.035, 0.022, { color: COAL, fur: 0.5, k: 0.04 }),
    coverts(FAN, COAL),
  ];
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R', x = side * B.hipX;
    const sh = mirror(B.shoulder, side), elbow = along(sh, side, B.upperArm), wrist = along(elbow, side, B.foreArm);
    p.push(
      ellipsoid(`patch${s}`, 'head', [side * 0.093, 1.066, 0.056], [0.024, 0.02, 0.028], { color: SNOW, fur: 0.35, paint: true, rot: [0.5, 0, side * 0.5] }),
      ellipsoid(`cheek${s}`, 'head', [side * 0.09, 0.978, 0.06], [0.05, 0.026, 0.06], { color: COAL, fur: 0.35, paint: true }),
      ellipsoid(`ring${s}`, 'head', [side * 0.072, 1.032, 0.1], [0.027, 0.027, 0.027], { color: SNOW, fur: 0.15, paint: true }),
      ellipsoid(`lining${s}`, `hand${s}`, [wrist[0] + side * (Math.cos(ARM_DROP) * 0.075 - Math.sin(ARM_DROP) * 0.028), wrist[1] - Math.sin(ARM_DROP) * 0.075 - Math.cos(ARM_DROP) * 0.028, 0], [0.075, 0.016, 0.03], { color: SNOW, fur: 0.25, fine: true, paint: true, rot: [0, 0, -side * ARM_DROP] }),
      capsule(`arm${s}`, `arm${s}`, sh, elbow, 0.055, 0.05, { color: COAL, fur: 0.5, k: 0.05 }),
      capsule(`fore${s}`, `fore${s}`, elbow, wrist, 0.05, 0.042, { color: COAL, fur: 0.5, k: 0.03 }),
      capsule(`thigh${s}`, `thigh${s}`, [x, B.hipY, 0], [x, B.kneeY, 0], 0.072, 0.05, { color: SNOW, fur: 0.5, k: 0.05 }),
      capsule(`shin${s}`, `shin${s}`, [x, B.kneeY, 0], [x, B.ankleY, 0], 0.052, 0.034, { color: WEB, fur: 0, k: 0.03 }),
    );
  }
  p.push(...PAWS.prims);
  return p;
}

const MIDNIGHT: Fabric = { weave: 'worsted', color: 0x1a2136 }, STEEL: Fabric = { weave: 'gold', color: SILVER }, OXBLOOD: Fabric = { weave: 'satin', color: 0x6e1423 };
const WEAR: Wear = {
  shoes: { kind: 'boot', color: 0x0e0e12, sock: 0x101014, shine: true },
  gloves: { color: 0x17151a, shine: true },
  trousers: { cloth: { weave: 'worsted', color: 0x161c2e }, braid: OXBLOOD },
  shirt: { cloth: { weave: 'poplin', color: 0x22242c }, collar: 'turned', sleeves: 0 },
  jacket: { cloth: MIDNIGHT, facing: { weave: 'satin', color: 0x14161f }, lapels: 'peak', buttons: { count: 4, color: SILVER }, closes: 0.8, sleeves: 0.98, double: true, long: { hem: 0.86, at: 0.84, wide: 0.06, fitted: true }, belt: { hide: 0x14110f, metal: STEEL }, piping: STEEL },
  neck: { kind: 'tie', cloth: { weave: 'satin', color: 0x0e0f14 } },
  cape: { cloth: { weave: 'flannel', color: 0x1a2236 }, lining: OXBLOOD, metal: STEEL },
  chain: STEEL,
};

function dress(rig: Rig, mats: Materials, hat: Hat | null): void {
  hat?.put(rig, mats);
  tailFan(rig, FAN);
  bill(rig, { at: [0, 0.988, 0.118], long: 0.15, wide: 0.036, deep: 0.032, hook: 0.022, pitch: 0.06, color: 0xe2562a, low: 0.013, shut: true, under: 0xe2562a, ridge: 0x17161a });
}

export function penguin(): CharacterSpec {
  const spec: CharacterSpec = {
    name: 'Penguin',
    bones: bipedBones(B),
    body: body(),
    wear: WEAR,
    paws: PAWS,
    furLength: 0.013,
    eyes: [
      { pos: [0.07, 1.032, 0.1], radius: 0.027, iris: 0x4a2c1a, yaw: 0.5 },
      { pos: [-0.07, 1.032, 0.1], radius: 0.027, iris: 0x4a2c1a, yaw: -0.5 },
    ],
    lid: 0x1d1f26,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX, step: 0.57 },
    seatRise: 0.1,
    tailBones: 1,
  }, cap = HATS.find((h) => h.name === 'Officer cap')!.make(spec);
  return { ...spec, furMask: cap.mask, dress: (rig, mats, worn) => dress(rig, mats, worn === undefined ? cap : worn) };
}
