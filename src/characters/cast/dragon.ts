import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Group, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { Rig } from '../rig';
import { capsule, ellipsoid, fieldAt, type Field, type Prim, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';
import { bipedBones, limbs, type Build, type LimbLook, type Part } from './build';
import { fangs, mouth } from './heads';
import { tailOf } from './tails';
import { paws } from './paws';
import { surface } from './fittings';
import { fedora, onBrow, type Brow, type Fedora } from './hats';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Dragon: "the collector". Violet hide, ivory horns, wings. Midnight-blue velvet, gold silk, and the ruby. */
const VIOLET = 0x6a3f9a, DEEP = 0x432767, LILAC = 0xcdb7e0;
const MIDNIGHT = 0x0b1440, BLACK = 0x1a1a22, WHITE = 0xf0ebe0, IVORY = 0xe9dfc8, MEMBRANE = 0x7f4a98, HAT = 0x14141a, BAND = 0x34343d;

const TAIL: V3[] = [[0, 0.52, -0.06], [0, 0.41, -0.215], [0, 0.29, -0.395], [0, 0.215, -0.585], [0, 0.255, -0.775], [0, 0.385, -0.91]];
const TAILED = tailOf(TAIL, [0.074, 0.066, 0.053, 0.039, 0.027, 0.014], { color: VIOLET, fur: 0 });
const B: Build = {
  hips: 0.6, spine: 0.72, chest: 0.89, neck: 1.05, head: [0, 1.16, 0.01],
  shoulder: [0.175, 1.0, 0], upperArm: 0.22, foreArm: 0.2,
  hipX: 0.095, hipY: 0.58, kneeY: 0.33, ankleY: 0.09,
  tail: TAIL,
};
const LOOK: LimbLook = { color: VIOLET, arm: [0.058, 0.048, 0.042], leg: [0.082, 0.06, 0.048], fur: 0 };
const HIPS: Part = { c: [0, 0.62, 0], r: [0.15, 0.11, 0.125] };
const BELLY: Part = { c: [0, 0.77, 0.015], r: [0.145, 0.14, 0.12] };
const CHEST: Part = { c: [0, 0.94, 0.005], r: [0.16, 0.135, 0.118] };

const PAWS = paws(B, { hand: DEEP, foot: DEEP, wrist: LOOK.arm[2], handR: 0.044, footR: 0.05, footLen: 0.15, fur: 0, fingers: 3, long: 1.55, thick: 0.275, toes: 4, pad: 0x7d5aa8, claws: 2 }, IVORY);

function body(): Prim[] {
  const hide = { color: VIOLET, fur: 0 };
  const p: Prim[] = [
    ellipsoid('hips', 'hips', HIPS.c, HIPS.r, { ...hide, k: 0.05 }),
    ellipsoid('belly', 'spine', BELLY.c, BELLY.r, { ...hide, k: 0.06 }),
    ellipsoid('chest', 'chest', CHEST.c, CHEST.r, { ...hide, k: 0.06 }),
    // Bare hide has no fur to hide a gap: the neck fills the collar, and widens into the back of the skull.
    capsule('neck', 'neck', [0, 1.03, -0.002], [0, 1.18, 0.007], 0.07, 0.088, { ...hide, k: 0.05 }),
    ellipsoid('nape', 'head', [0, 1.25, 0.006], [0.114, 0.088, 0.112], { ...hide, k: 0.06 }),
    ellipsoid('skull', 'head', [0, 1.28, 0.02], [0.135, 0.115, 0.14], { ...hide, k: 0.04 }),
    ellipsoid('snout', 'head', [0, 1.255, 0.2], [0.078, 0.06, 0.125], { ...hide, k: 0.05 }),
    ellipsoid('jaw', 'head', [0, 1.208, 0.172], [0.064, 0.032, 0.116], { color: LILAC, fur: 0, k: 0.01 }),
    ellipsoid('throat', 'head', [0, 1.13, 0.1], [0.075, 0.11, 0.055], { color: LILAC, fur: 0, paint: true }),
    ...limbs(B, LOOK),
    ...PAWS.prims,
  ];
  p.push(...TAILED.prims);
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R';
    p.push(
      ellipsoid(`brow${s}`, 'head', [side * 0.076, 1.349, 0.094], [0.05, 0.016, 0.046], { color: 0x553180, fur: 0, k: 0.03 }),
      // The hide swells round the root of each horn, which grows out of it.
      ellipsoid(`socket${s}`, 'head', [side * 0.12, 1.3, -0.052], [0.05, 0.046, 0.05], { ...hide, k: 0.035 }),
      ellipsoid(`nostril${s}`, 'head', [side * 0.034, 1.288, 0.3], [0.026, 0.024, 0.028], { color: DEEP, fur: 0, k: 0.025 }),
    );
  }
  return p;
}

/** At home among the collection: a velvet smoking jacket with quilted collar and cuffs, fastened with cord, a gold waistcoat, and a silk cravat held by a ruby. */
const QUILT: Fabric = { weave: 'quilted', color: 0x0f1838 }, GOLD: Fabric = { weave: 'satin', color: 0xb98d3a };
const WEAR: Wear = {
  shoes: { kind: 'laced', color: 0x151a33, sock: 0x111426, shine: true },
  gloves: { color: 0xc4b48e },
  trousers: { cloth: { weave: 'worsted', color: BLACK }, braid: { weave: 'satin', color: 0x101015 } },
  shirt: { cloth: { weave: 'poplin', color: WHITE }, collar: 'wing', sleeves: 0, links: 0xc9a24a },
  waistcoat: { cloth: { ...GOLD, stripe: { color: 0x8a6524, gap: 0.012, width: 0.003 } }, back: { weave: 'satin', color: 0x101015 }, buttons: { count: 5, color: 0xe2c27a }, closes: 0.5 },
  jacket: { cloth: { weave: 'velvet', color: MIDNIGHT }, facing: QUILT, cuffs: QUILT, lapels: 'shawl', buttons: { count: 3, color: 0xc9a24a }, closes: 0.16, sleeves: 0.98, frogs: { weave: 'satin', color: 0xc9a045 } },
  neck: { kind: 'cravat', cloth: { weave: 'satin', color: 0xe9e0cc }, pin: 0xb3081f },
};

/** A horn: a tube that tapers to a point along a curve. */
function hornGeometry(points: V3[], radius: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const geo = new TubeGeometry(curve, 18, radius, 12);
  const pos = geo.attributes.position, uv = geo.attributes.uv, centre = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = uv.getX(i);
    curve.getPoint(t, centre);
    const keep = 1 - 0.92 * t;
    pos.setXYZ(i, centre.x + (pos.getX(i) - centre.x) * keep, centre.y + (pos.getY(i) - centre.y) * keep, centre.z + (pos.getZ(i) - centre.z) * keep);
  }
  geo.computeVertexNormals();
  return geo;
}

/** The left horn, from its root to its tip, and how thick it is there. */
const HORN: V3[] = [[0.075, 1.282, -0.018], [0.128, 1.306, -0.06], [0.2, 1.35, -0.11], [0.225, 1.45, -0.2], [0.21, 1.51, -0.29]], HORN_R = 0.03;
/** The left eye. */
const EYE: V3 = [0.072, 1.31, 0.122], EYE_R = 0.028;

/** A black fedora, set level between the horns: they come out from under its brim and rise behind it. */
const FEDORA: Fedora = {
  crown: 0.104, deep: 0.117, z: 0.022, tip: 0.02, high: 0.106, from: 1.4,
  brim: (a) => 0.165 + 0.014 * Math.max(0, Math.sin(a)) ** 1.5,
};
/** What besides the head could hold the hat up: the lids, and the horns all along. */
const KNOBS = [1, -1].flatMap((side) => {
  const horn = new CatmullRomCurve3(HORN.map((p) => new Vector3(...p)));
  return [{ at: [EYE[0] * side, EYE[1], EYE[2]] as V3, r: EYE_R * 1.1 }, ...Array.from({ length: 24 }, (_, i) => { const p = horn.getPoint(i / 23); return { at: [p.x * side, p.y, p.z] as V3, r: HORN_R * (1 - 0.92 * (i / 23)) }; })];
});

/** Where each wing comes through the back of the jacket: the middle of the opening, and half its size, with how far the shoulder stands out of it. */
export const OPENING = { x: 0.055, y: 0.976, wide: 0.035, high: 0.054, deep: 0.024 };
/** How far back the jacket lies there. */
export const backAt = (x: number, y: number): number => -0.1405 + 2.1 * (x - 0.02) ** 2 + 0.2 * Math.max(0, y - 1.01);

/** Hat, horns, crest, wings, back spines, tail spade and claws. */
function dress(rig: Rig, mats: Materials, prims: Prim[], fit: Brow): void {
  const head = rig.bone('head'), h = rig.rest('head');
  const bone = new MeshPhysicalMaterial({ color: 0xa8946f, roughness: 0.55, clearcoat: 0.15, envMapIntensity: 0.6 });
  mouth(rig, prims, { from: [0, 1.225, 0.2], nose: null, part: 0.02, sag: 0.02, lift: 0.12, round: 1.75, out: 0.001, thick: 0.0024, color: 0x1e1230 });
  fangs(rig, [0.03, 1.219, 0.302], 0.016, bone);
  for (const side of [1, -1]) {
    add(head, hornGeometry(HORN.map(([x, y, z]) => [side * x, y - h.y, z - h.z]), HORN_R), bone);
  }
  const hat = fedora(head, h, fit, FEDORA, mats.felt(HAT), mats.felt(BAND));
  const dark = new MeshStandardMaterial({ color: 0x1e1230, roughness: 0.6 });
  for (const side of [1, -1]) add(head, new SphereGeometry(0.006, 8, 6), dark, { x: side * 0.036, y: 1.296 - h.y, z: 0.326 - h.z, cast: false });

  // Wings, folded against the back. Four fingers spread from a knuckle, and skin is stretched between them: it bellies
  // out behind, is cut back in a curve between one tip and the next, and has a thickness.
  const knuckle = new Vector3(0.1, 0.21, -0.02), tips = [[0.36, 0.25, -0.035], [0.33, -0.03, -0.03], [0.215, -0.15, -0.02], [0.09, -0.225, -0.005], [0, -0.036, 0.004], [0, 0, 0]].map((p) => new Vector3(...p as V3));
  /** A place along a finger, 0 at the knuckle to 1 at its tip. The fingers are arched, like the ribs of an umbrella; the last two run in through the jacket: the lower edge of the skin, and the arm the wing grows from. */
  const finger = (i: number, r: number): Vector3 => knuckle.clone().lerp(tips[i], r).add(new Vector3(0, i < 3 ? 0.022 * Math.sin(Math.PI * r) : 0, i < 4 ? -0.026 * Math.sin(Math.PI * r) : 0));
  const membrane = new MeshStandardMaterial({ color: MEMBRANE, roughness: 0.7, side: DoubleSide }), strut = new MeshStandardMaterial({ color: DEEP, roughness: 0.6 });
  const welt = new MeshPhysicalMaterial({ color: MIDNIGHT, roughness: 0.6 });
  for (const side of [1, -1]) {
    // Rooted on the shoulder blades, each on a bone of its own: swept back and out standing, shut on a seat (animator.ts).
    // Each wing is drawn for its own side. Mirroring one with a negative scale turns its faces inside out to the lights.
    const wing = new Group(), own = (p: Vector3): V3 => [p.x * side, p.y, p.z];
    wing.scale.setScalar(1.15);
    for (let i = 0; i < 5; i++) add(wing, surface(12, 28, (r, c) => {
      // Out over the near face from one finger to the next, and back over the far one.
      const near = c <= 0.5, t = near ? c * 2 : 2 - c * 2, belly = Math.sin(Math.PI * t), k = r * (1 - (i === 4 ? 0 : i === 3 ? 0.36 : 0.24) * belly);
      const p = finger(i, k).lerp(finger(i + 1, k), t);
      p.z += -0.034 * belly * Math.sqrt(k) * (i === 4 ? 0 : i === 3 ? 0.6 : 1) + (near ? 1 : -1) * 0.0028 * Math.sqrt(1 - r ** 6);
      return own(p);
    }, true), membrane);
    for (let i = 0; i < 4; i++) add(wing, hornGeometry(Array.from({ length: 7 }, (_, k) => own(finger(i, k / 6))), i ? 0.0095 : 0.012), strut);
    // The arm, thickest where it comes out of the shoulder.
    const from = new Vector3(...own(tips[5])), to = new Vector3(...own(knuckle)), arm = new CylinderGeometry(0.0125, 0.024, from.distanceTo(to), 16, 6);
    arm.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.add(to).multiplyScalar(0.5).toArray());
    add(wing, arm, strut);
    add(wing, new SphereGeometry(0.024, 16, 12), strut);
    add(wing, new SphereGeometry(0.0145, 12, 10), strut, { x: knuckle.x * side, y: knuckle.y, z: knuckle.z });
    // The thumb: a claw at the bend.
    add(wing, hornGeometry([[0.1, 0.215, -0.02], [0.094, 0.238, -0.012], [0.1, 0.262, 0.004]].map(([x, y, z]) => [x * side, y, z]), 0.0085), bone);
    rig.bone(side === 1 ? 'wingL' : 'wingR').add(wing);
    // The shoulder it turns on stays with the back, and comes out through an opening tailored in the jacket, with a corded hem.
    const chest = rig.bone('chest'), c = rig.rest('chest'), { x, y } = OPENING;
    const shoulder = new SphereGeometry(1, 20, 14); shoulder.scale(OPENING.wide, OPENING.high, OPENING.deep);
    add(chest, shoulder, strut, { x: side * x - c.x, y: y - c.y, z: backAt(x, y) - c.z });
    const hem = new CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2, px = x + OPENING.wide * Math.cos(a), py = y + OPENING.high * Math.sin(a);
      return new Vector3(side * px - c.x, py - c.y, backAt(px, py) - 0.001 - c.z);
    }), true);
    add(chest, new TubeGeometry(hem, 48, 0.005, 8, true), welt);
  }

  // Spines down the back of the neck and along the tail, and a spade at the tip.
  const spine = new MeshStandardMaterial({ color: DEEP, roughness: 0.7 });
  const neck = rig.bone('neck'), n = rig.rest('neck');
  const hide: Field = { prims: prims.filter((p) => !p.paint) };
  // And a crest over the head, from under the back of the hat down to where the neck's begin.
  for (let i = 0; i < 6; i++) {
    const a = 0.42 - i * 0.36, out = new Vector3(0, Math.cos(a), Math.sin(a)), at = new Vector3(0, 1.28, 0.02).addScaledVector(out, 0.2), tall = 0.05 * Math.sin(Math.PI * (0.22 + 0.62 * (i / 5)));
    while (fieldAt(hide, 0, at.y, at.z) > 0) at.addScaledVector(out, -0.002);
    const lean = out.clone().add(new Vector3(0, -Math.sin(a) * 0.55, -Math.cos(a) * 0.55)).normalize();
    at.addScaledVector(lean, tall * 0.24).sub(h);
    // None where the hat is.
    if (hat.worldToLocal(head.localToWorld(at.clone().addScaledVector(lean, tall * 0.5))).y > -0.004) continue;
    const spike = add(head, new ConeGeometry(tall * 0.36, tall, 4), spine, { x: 0, y: at.y, z: at.z });
    spike.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), lean); spike.scale.x = 0.5;
  }
  for (let i = 0; i < 3; i++) {
    // Clear of the collar, each standing on the hide.
    const y = 1.142 + i * 0.036;
    let z = -0.2;
    while (fieldAt(hide, 0, y, z) > 0 && z < 0) z += 0.002;
    add(neck, new ConeGeometry(0.014, 0.045, 4), spine, { y: y + 0.006 - n.y, z: z - 0.012 - n.z, rx: -Math.PI / 2 + 0.5 }).scale.x = 0.5;
  }
  const N = TAIL.length - 1;
  for (let j = 0; j < 15; j++) {
    // Along the top of the tail, smaller and closer towards its end.
    const u = 0.9 + 3.9 * (j / 14), bone = Math.floor(u), q = TAILED.at(u), at = rig.rest(`tail${bone}`), up = new Vector3().crossVectors(q.t, new Vector3(1, 0, 0)).normalize();
    if (up.y < 0) up.negate();
    const lean = up.clone().addScaledVector(q.t, 0.45).normalize(), tall = q.r * 0.62 + 0.006, foot = q.p.clone().addScaledVector(up, q.r * 0.96).addScaledVector(lean, tall * 0.4).sub(at);
    const spike = add(rig.bone(`tail${bone}`), new ConeGeometry(tall * 0.42, tall, 4), spine, { x: foot.x, y: foot.y, z: foot.z });
    spike.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), lean);
    spike.scale.x = 0.5;
  }
  // The spade sits on the very end of the tail, pointing along its last stretch.
  const last = N - 1, end = TAILED.at(N), tip = end.p.toArray(), lastAt = rig.rest(`tail${last}`), along = end.t;
  const blade = new ConeGeometry(0.06, 0.12, 4);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.28);
  const spade = add(rig.bone(`tail${last}`), blade, spine, { x: tip[0] + along.x * 0.04 - lastAt.x, y: tip[1] + along.y * 0.04 - lastAt.y, z: tip[2] + along.z * 0.04 - lastAt.z });
  spade.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along);

}

export function dragon(): CharacterSpec {
  const prims = body(), fit = onBrow(prims, FEDORA, KNOBS);
  return {
    name: 'Dragon',
    bones: [...bipedBones(B), { name: 'wingL', parent: 'chest', pos: [0.055, 0.99, -0.14] }, { name: 'wingR', parent: 'chest', pos: [-0.055, 0.99, -0.14] }],
    body: prims,
    wear: WEAR,
    paws: PAWS,
    furLength: 0,
    scales: 58,
    eyes: [
      { pos: EYE, radius: EYE_R, iris: 0x3fc4b0, yaw: 0.35 },
      { pos: [-EYE[0], EYE[1], EYE[2]], radius: EYE_R, iris: 0x3fc4b0, yaw: -0.35 },
    ],
    lid: 0x3a2259,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.1,
    tailBones: TAIL.length - 1,
    dress: (rig, mats) => dress(rig, mats, prims, fit),
  };
}
