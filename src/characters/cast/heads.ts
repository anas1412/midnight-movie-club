import { CatmullRomCurve3, ConeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3, type Material } from 'three';
import { add, rbox } from '../../render/geometry';
import type { Rig } from '../rig';
import { capsule, ellipsoid, fieldAt, type Field, type Prim, type V3 } from '../sdf';
import { surface } from './fittings';

/**
 * The parts of a face, after the animals' own: ears that are cups open to the front, a muzzle made of a bridge, two
 * whisker pads and a chin, with the mouth in the crease between them, a nose with nostrils, and birds' bills with
 * two halves. Each guest says where they go; everything here is mirrored, given for the left.
 */
const { sin, cos, PI, max, abs } = Math;
const SIDES = [['L', 1], ['R', -1]] as const;
const flip = (p: V3, side: number): V3 => [p[0] * side, p[1], p[2]];

/** Upright ears that come to a point: a cone, hollowed from the front. `open` is how far out to the side they face. */
export function pointedEars(o: { root: V3; tip: V3; r: [number, number]; open: number; back: number; inside: number; fur: number }): Prim[] {
  return SIDES.flatMap(([s, side]) => {
    const a = flip(o.root, side), b = flip(o.tip, side), f: V3 = [side * sin(o.open), 0, cos(o.open)], at = (k: number, out: number): V3 => a.map((v, i) => v + (b[i] - v) * k + f[i] * out) as V3;
    return [
      capsule(`ear${s}`, `ear${s}`, a, b, o.r[0], o.r[1], { color: o.back, fur: o.fur, k: 0.03 }),
      capsule(`earIn${s}`, `ear${s}`, at(0.14, o.r[0] * 0.62), at(0.86, o.r[1] + o.r[0] * 0.1), o.r[0] * 0.74, o.r[1] * 0.5, { color: o.inside, fur: o.fur * 0.5, k: 0.01, carve: true }),
    ];
  });
}

/** Round or long ears: a thick leaf, `r` across by `tall`, dished in front, leaving a rim. */
export function roundEars(o: { at: V3; r: number; tall?: number; thick: number; open: number; lean?: number; tip?: number; back: number; inside: number; fur: number; furIn?: number }): Prim[] {
  const tall = o.tall ?? o.r, lean = o.lean ?? 0, tip = o.tip ?? 0;
  return SIDES.flatMap(([s, side]) => {
    // Its own directions: up the ear, out of the front of it, and across.
    const y = new Vector3(side * sin(lean), cos(lean) * cos(tip), -sin(tip)).normalize(), z = new Vector3(side * sin(o.open), 0, cos(o.open)).addScaledVector(y, 0), x = new Vector3();
    z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z);
    const axes: [V3, V3, V3] = [x.toArray() as V3, y.toArray() as V3, z.toArray() as V3], c = flip(o.at, side), q = o.thick * 0.95;
    return [
      ellipsoid(`ear${s}`, `ear${s}`, c, [o.r, tall, o.thick], { color: o.back, fur: o.fur, k: 0.03, axes }),
      ellipsoid(`earIn${s}`, `ear${s}`, [c[0] + axes[2][0] * q, c[1] + axes[2][1] * q - tall * 0.02, c[2] + axes[2][2] * q], [o.r * 0.74, tall * 0.8, o.thick * 1.02], { color: o.inside, fur: o.furIn ?? o.fur * 0.3, k: 0.008, axes, carve: true }),
    ];
  });
}

/** The front of a mammal's face. `bridge` runs from the brow to the nose, `pads` carry the whiskers, `chin` is the lower jaw. */
export function muzzle(o: { bridge: [V3, V3, number, number]; pads: [V3, V3]; chin: [V3, V3, number, number]; color: number; under: number; fur: number }): Prim[] {
  return [
    capsule('snout', 'head', ...o.bridge, { color: o.color, fur: o.fur, k: 0.05 }),
    capsule('chin', 'head', ...o.chin, { color: o.under, fur: o.fur, k: 0.014 }),
    ...SIDES.map(([s, side]) => ellipsoid(`lip${s}`, 'head', flip(o.pads[0], side), o.pads[1], { color: o.under, fur: o.fur, k: 0.012 })),
  ];
}

/** Cheeks: a full side to the face, and with `ruff` the longer fur swept out and back from it to a point. */
export function cheeks(o: { at: V3; r: V3; color: number; fur: number; ruff?: [V3, number] }): Prim[] {
  return SIDES.flatMap(([s, side]) => [
    ellipsoid(`cheek${s}`, 'head', flip(o.at, side), o.r, { color: o.color, fur: o.fur, k: 0.06 }),
    ...(o.ruff ? [capsule(`ruff${s}`, 'head', flip([o.at[0] + 0.012, o.at[1] - 0.004, o.at[2] - 0.008], side), flip(o.ruff[0], side), o.ruff[1], 0.01, { color: o.color, fur: o.fur, k: 0.05 })] : []),
  ]);
}

/** Short dark fur round the eyes, and the ridge of the brow over them. */
export function sockets(o: { eye: V3; r: number; dark: number; brow?: { color: number; out: number; up: number } }): Prim[] {
  return SIDES.flatMap(([s, side]) => [
    ellipsoid(`socket${s}`, 'head', flip(o.eye, side), [o.r * 1.32, o.r * 1.16, o.r * 1.2], { color: o.dark, fur: 0.06, paint: true }),
    ...(o.brow ? [ellipsoid(`ridge${s}`, 'head', flip([o.eye[0] * 0.98, o.eye[1] + o.r * o.brow.up, o.eye[2] - o.r * 0.25], side), [o.r * 1.35, o.r * 0.5, o.r * 0.8 + o.brow.out], { color: o.brow.color, fur: 0.35, k: 0.03, rot: [0, side * 0.3, side * -0.12] })] : []),
  ]);
}

/** The mouth: a line from under the nose, parting to either side along the crease under the lips and turning up at the corners. */
export interface Mouth {
  /** A place well inside the muzzle that the line is measured round. */
  from: V3;
  /** Angles below level: where the line under the nose starts (null for none), where the lips part, how far they sag, and how much the corners lift. */
  nose: number | null; part: number; sag: number; lift: number;
  /** How far round each side it goes, radians. */
  round: number;
  /** How far it lies out from the skin, to show through the fur. */
  out: number; thick?: number; color?: number;
}

export function mouth(rig: Rig, prims: Prim[], o: Mouth): void {
  const head = rig.bone('head'), rest = rig.rest('head'), f: Field = { prims: prims.filter((p) => p.bone === 'head' && !p.paint) };
  const on = (turn: number, below: number): Vector3 => {
    const d: V3 = [sin(turn) * cos(below), -sin(below), cos(turn) * cos(below)];
    let k = 0.004;
    while (k < 0.16 && fieldAt(f, o.from[0] + d[0] * k, o.from[1] + d[1] * k, o.from[2] + d[2] * k) <= 0) k += 0.0015;
    k += o.out - 0.0008;
    return new Vector3(o.from[0] + d[0] * k - rest.x, o.from[1] + d[1] * k - rest.y, o.from[2] + d[2] * k - rest.z);
  };
  const r = o.thick ?? 0.0021, ink = new MeshStandardMaterial({ color: o.color ?? 0x1a100d, roughness: 0.7 });
  const draw = (points: Vector3[], steps: number): void => {
    // It thins away towards its end.
    const path = new CatmullRomCurve3(points), g = new TubeGeometry(path, steps, r, 6), p = g.getAttribute('position'), c = new Vector3();
    for (let i = 0; i <= steps; i++) { const k = i / steps, thin = 1 - 0.75 * max(0, (k - 0.6) / 0.4) ** 2; path.getPointAt(k, c); for (let j = 0; j <= 6; j++) { const q = i * 7 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * thin, c.y + (p.getY(q) - c.y) * thin, c.z + (p.getZ(q) - c.z) * thin); } }
    add(head, g, ink, { cast: false });
  };
  if (o.nose !== null) { const top = o.nose; draw([0, 0.33, 0.66, 1].map((k) => on(0, o.part + (top - o.part) * k)), 10); }
  for (const side of [1, -1]) draw(Array.from({ length: 13 }, (_, i) => { const k = i / 12; return on(side * k * o.round, o.part + o.sag * sin(PI * Math.min(1, k * 1.35)) - o.lift * k * k); }), 36);
}

/** A mammal's nose: broad above, narrow below, with a comma of a nostril to each side. */
export function snub(rig: Rig, at: V3, r: number, color: number, wide = 1.25): void {
  const rest = rig.rest('head'), g = new SphereGeometry(r, 28, 20), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    // The nostrils are pressed into it, curling out to the sides.
    const dent = SIDES.reduce((s, [, side]) => s + Math.exp(-(((x - side * (0.5 + 0.12 * (y + 0.1))) / 0.17) ** 2 + ((y + 0.12) / 0.2) ** 2)), 0) * max(0, z);
    p.setXYZ(i, x * r * wide * (0.86 + 0.3 * y - 0.12 * y * y), y * r * 0.84 - 0.1 * r * abs(x), z * r * (0.82 - 0.38 * dent));
  }
  g.computeVertexNormals();
  add(rig.bone('head'), g, new MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 3 }), { x: at[0], y: at[1] - rest.y, z: at[2] - rest.z });
}

/** Two front teeth, showing under the lip. */
export function teeth(rig: Rig, at: V3, wide: number, tall: number, material: Material): void {
  const rest = rig.rest('head');
  for (const side of [1, -1]) add(rig.bone('head'), rbox(wide * 0.94, tall, wide * 0.5, wide * 0.2), material, { x: at[0] + side * wide * 0.5, y: at[1] - rest.y, z: at[2] - rest.z, rx: 0.1, cast: false });
}

/** A pair of fangs. */
export function fangs(rig: Rig, at: V3, long: number, material: Material): void {
  const rest = rig.rest('head');
  for (const side of [1, -1]) add(rig.bone('head'), new ConeGeometry(long * 0.32, long, 10), material, { x: side * at[0], y: at[1] - rest.y - long * 0.3, z: at[2] - rest.z, rx: PI, cast: false });
}

/** A bird's bill: the upper half curving down over the lower, the gape running back between them. `pitch` is how far it points down. */
export function bill(rig: Rig, o: { at: V3; long: number; wide: number; deep: number; hook: number; pitch: number; color: number; low: number }): void {
  const rest = rig.rest('head'), g = new Group();
  g.position.set(o.at[0], o.at[1] - rest.y, o.at[2] - rest.z);
  g.rotation.x = o.pitch;
  const horn = new MeshPhysicalMaterial({ color: o.color, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.25, envMapIntensity: 3 });
  const half = (long: number, wide: number, top: (t: number) => number, bottom: (t: number) => number): void => {
    add(g, surface(28, 28, (k, c) => {
      const t = k ** 0.8, a = c * PI * 2, w = wide * (1 - t) ** 0.72 * (1 - 0.18 * sin(PI * t)), y1 = top(t), y0 = bottom(t), ca = cos(a), sa = sin(a);
      // A ridge along the top, flat sides, and a sharp edge below.
      return [w * Math.sign(ca) * abs(ca) ** 0.85, (y1 + y0) / 2 + ((y1 - y0) / 2) * sa * (0.94 + 0.06 * sa), t * long];
    }, true), horn);
  };
  const fall = (t: number): number => o.hook * t ** 2.6;
  half(o.long, o.wide, (t) => o.deep * (1 - 0.1 * t - 0.9 * t ** 2.5) - fall(t), (t) => 0.0008 - fall(t));
  half(o.long * 0.9, o.wide * 0.9, (t) => -0.0012 - fall(t) * 0.55, (t) => -o.low * (1 - t ** 1.7) - 0.0012 - fall(t) * 0.55);
  rig.bone('head').add(g);
}
