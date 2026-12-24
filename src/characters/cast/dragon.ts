import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Group, MeshPhysicalMaterial, MeshStandardMaterial, Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { brow, oval, seat, type Brow } from './hats';
import type { Rig } from '../rig';
import { capsule, ellipsoid, fieldAt, type Field, type Prim, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';
import { bipedBones, limbs, type Build, type LimbLook, type Part } from './build';
import { fangs, mouth } from './heads';
import { tailOf } from './tails';
import { nails, paws } from './paws';
import { ribbonBow } from './fittings';
import type { Fabric, Wear } from '../tailoring/wear';

/** The Dragon: "the illusionist". Violet hide, ivory horns, small wings. Top hat, black tailcoat, white tie. */
const VIOLET = 0x6a3f9a, DEEP = 0x432767, LILAC = 0xcdb7e0;
const BLACK = 0x1a1a22, WHITE = 0xf0ebe0, IVORY = 0xe9dfc8, PLUM = 0x8a4a86;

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

const PAWS = paws(B, { hand: DEEP, foot: DEEP, wrist: LOOK.arm[2], handR: 0.044, footR: 0.05, footLen: 0.15, fur: 0, fingers: 3, long: 1.55, thick: 0.275, toes: 4, pad: 0x7d5aa8, claws: 2 });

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
      ellipsoid(`brow${s}`, 'head', [side * 0.074, 1.336, 0.098], [0.05, 0.019, 0.05], { color: DEEP, fur: 0, k: 0.03 }),
      // The hide swells round the root of each horn, which grows out of it.
      ellipsoid(`socket${s}`, 'head', [side * 0.12, 1.3, -0.052], [0.05, 0.046, 0.05], { ...hide, k: 0.035 }),
      ellipsoid(`nostril${s}`, 'head', [side * 0.034, 1.288, 0.3], [0.026, 0.024, 0.028], { color: DEEP, fur: 0, k: 0.025 }),
    );
  }
  return p;
}

/** White tie: a tailcoat with peaked satin lapels, white waistcoat, wing collar, and braid down the trousers. */
const SILK: Fabric = { weave: 'satin', color: 0x101015 };
const WEAR: Wear = {
  trousers: { cloth: { weave: 'worsted', color: BLACK }, braid: SILK },
  shirt: { cloth: { weave: 'poplin', color: WHITE }, collar: 'wing', sleeves: 0, links: 0xf6f1e6 },
  waistcoat: { cloth: { weave: 'poplin', color: 0xeae4d6 }, back: { weave: 'poplin', color: 0xeae4d6 }, buttons: { count: 3, color: 0xf6f1e6 }, closes: 0.02, lapels: { weave: 'poplin', color: 0xeae4d6 } },
  jacket: { cloth: { weave: 'worsted', color: BLACK }, facing: SILK, lapels: 'peak', buttons: { count: 2, color: 0x17171c }, closes: 0.04, sleeves: 1, tails: true, flower: { weave: 'poplin', color: 0xf3efe6 } },
  neck: { kind: 'bow', cloth: { weave: 'poplin', color: 0xf0ebe0 } },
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

/** Horns, top hat, wings, back spines, tail spade and fingers. */
function dress(rig: Rig, mats: Materials, fit: Brow, prims: Prim[]): void {
  nails(rig, PAWS.claws, IVORY);
  const head = rig.bone('head'), h = rig.rest('head');
  const bone = new MeshPhysicalMaterial({ color: 0xa8946f, roughness: 0.55, clearcoat: 0.15, envMapIntensity: 0.6 });
  mouth(rig, prims, { from: [0, 1.225, 0.2], nose: null, part: 0.02, sag: 0.02, lift: 0.12, round: 1.75, out: 0.001, thick: 0.0024, color: 0x1e1230 });
  fangs(rig, [0.03, 1.219, 0.302], 0.016, bone);
  for (const side of [1, -1]) {
    add(head, hornGeometry([[side * 0.075, 1.282 - h.y, -0.018 - h.z], [side * 0.128, 1.306 - h.y, -0.06 - h.z], [side * 0.2, 1.35 - h.y, -0.11 - h.z], [side * 0.225, 1.45 - h.y, -0.2 - h.z], [side * 0.21, 1.51 - h.y, -0.29 - h.z]], 0.03), bone);
  }
  // Silk plush, brushed until it shines.
  const felt = new MeshPhysicalMaterial({ color: 0x0d0d11, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.3, sheenRoughness: 0.4 });
  // The horns grow from the sides of the head and sweep back, clear of the brim.
  const hat = seat(head, h, fit);
  hat.rotation.set(0.04, 0, -0.05);
  oval(hat, fit, [[1, 0], [1.28, -0.003], [1.35, 0.006], [1.32, 0.017], [1.03, 0.012], [1, 0.17], [1.07, 0.182], [0, 0.182]], felt);
  oval(hat, fit, [[1.045, 0.013], [1.036, 0.05]], mats.felt(PLUM));
  ribbonBow(hat, mats.felt(PLUM), { x: fit.rx * 1.041, y: 0.032, z: 0, ry: Math.PI / 2 }, 0.034, 0.06);
  const dark = new MeshStandardMaterial({ color: 0x1e1230, roughness: 0.6 });
  for (const side of [1, -1]) add(head, new SphereGeometry(0.006, 8, 6), dark, { x: side * 0.036, y: 1.296 - h.y, z: 0.326 - h.z, cast: false });

  // Small wings, folded against the back.
  // Each wing is drawn for its own side, `s` = 1 or -1 across x. Mirroring one with a negative scale
  // turns its faces inside out to the lights, and it shades black from behind.
  const outlineFor = (s: number): Shape => {
    const o = new Shape();
    o.moveTo(0, 0);
    o.lineTo(s * 0.1, 0.2);
    o.lineTo(s * 0.34, 0.26);
    o.quadraticCurveTo(s * 0.27, 0.12, s * 0.3, -0.02);
    o.quadraticCurveTo(s * 0.21, 0.02, s * 0.2, -0.12);
    o.quadraticCurveTo(s * 0.12, -0.06, s * 0.08, -0.2);
    o.quadraticCurveTo(s * 0.05, -0.08, 0, 0);
    return o;
  };
  const membrane = new MeshStandardMaterial({ color: PLUM, roughness: 0.75, side: DoubleSide });
  const strut = new MeshStandardMaterial({ color: DEEP, roughness: 0.6 });
  for (const side of [1, -1]) {
    // Rooted on the shoulder blades, each on a bone of its own: swept back and out standing, shut on a seat (animator.ts).
    const wing = new Group();
    wing.scale.setScalar(1.2);
    add(wing, new ShapeGeometry(outlineFor(side), 10), membrane);
    for (const [x, y] of [[0.34, 0.26], [0.3, -0.02], [0.2, -0.12], [0.08, -0.2]]) {
      const from = new Vector3(side * 0.1, 0.2, 0), to = new Vector3(side * x, y, 0), len = from.distanceTo(to);
      const rib = add(wing, new CylinderGeometry(0.004, 0.008, len, 6), strut, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
      rib.rotation.z = Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2;
    }
    const arm = add(wing, new CylinderGeometry(0.011, 0.008, 0.224, 6), strut, { x: side * 0.05, y: 0.1 });
    arm.rotation.z = -side * Math.atan2(0.1, 0.2);
    rig.bone(side === 1 ? 'wingL' : 'wingR').add(wing);
  }

  // Spines down the back of the neck and along the tail, and a spade at the tip.
  const spine = new MeshStandardMaterial({ color: DEEP, roughness: 0.7 });
  const neck = rig.bone('neck'), n = rig.rest('neck');
  const hide: Field = { prims: prims.filter((p) => !p.paint) };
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
  const prims = body(), fit = brow(prims, 1.358);
  return {
    name: 'Dragon',
    bones: [...bipedBones(B), { name: 'wingL', parent: 'chest', pos: [0.055, 0.99, -0.14] }, { name: 'wingR', parent: 'chest', pos: [-0.055, 0.99, -0.14] }],
    body: prims,
    wear: WEAR,
    furLength: 0,
    scales: 58,
    eyes: [
      { pos: [0.072, 1.31, 0.122], radius: 0.028, iris: 0x3fc4b0, yaw: 0.35 },
      { pos: [-0.072, 1.31, 0.122], radius: 0.028, iris: 0x3fc4b0, yaw: -0.35 },
    ],
    lid: 0x3a2259,
    legs: { thigh: B.hipY - B.kneeY, shin: B.kneeY - B.ankleY, ankle: B.ankleY, hipWidth: B.hipX },
    seatRise: 0.1,
    tailBones: TAIL.length - 1,
    dress: (rig, mats) => dress(rig, mats, fit, prims),
  };
}
