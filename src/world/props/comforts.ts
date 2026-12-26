import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, DoubleSide, type Material } from 'three';
import { seeded } from '../../core/math';
import { add, finer, drape, drawn, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pad } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';
import { bottle, COUPE, glassware } from './bar';

// What makes the house lived in: the palms, the hat stand, the drinks beside a sofa, curtains drawn on the street.

/** How far a palm may spread each way from the middle of its pot before it meets a wall or a neighbour. Metres. */
export interface Spread { x0?: number; x1?: number; z0?: number; z1?: number }

/**
 * A parlour palm in a brass-bound pot. `seed` gives each its own spread of leaves. A leaf on a side with little
 * room grows up straighter instead of out, as far as it must to stay within `spread`.
 */
export function palm(mats: Materials, { seed = 1, tall = 1, spread = {} }: { seed?: number; tall?: number; spread?: Spread } = {}): Prop {
  const g = new Group(), r = seeded(seed), leaf = palmLeaf(), stem = mats.felt(0x4d5a2a);
  add(g, turned([[0, 0], [0.13, 0], [0.136, 0.01], [0.13, 0.03], [0.15, 0.1], [0.176, 0.24], [0.18, 0.29], [0.19, 0.3], [0.19, 0.325], [0.176, 0.33], [0.166, 0.3], [0, 0.295]], 28), mats.wood(PALETTE.soot, 1));
  for (const [y, rr] of [[0.075, 0.1455], [0.245, 0.1775]]) add(g, new CylinderGeometry(rr + 0.003, rr - 0.001, 0.014, 28, 1, true), mats.brass, { y, cast: false });
  add(g, new CylinderGeometry(0.166, 0.166, 0.01, 20), mats.felt(0x2a1c12), { y: 0.3, cast: false });
  const { x0 = -Infinity, x1 = Infinity, z0 = -Infinity, z1 = Infinity } = spread, clear = 0.01;
  const pos: number[] = [], n = 13;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.4, up = 0.55 + 0.45 * (1 - i / n), long = (0.62 + r() * 0.22) * tall, foot = 0.03 + r() * 0.03;
    // The rib: up from the soil and over, further out for the older leaves.
    const far = (0.22 + 0.42 * (i / n)) * tall, top = 0.3 + long * (0.75 + 0.55 * up), c = Math.cos(a), s = Math.sin(a);
    // The leaf at a share `k` of its full reach: the less of it, the less its end hangs over.
    const grow = (k: number): { rib: CatmullRomCurve3; blades: Vector3[] } => {
      const out = far * k, hang = (0.1 * tall + 0.12 * (i / n)) * k - 0.14 * tall * (1 - k);
      const rib = new CatmullRomCurve3([[foot, 0.29], [foot + out * 0.25, 0.3 + (top - 0.3) * 0.55], [foot + out * 0.65, top], [foot + out * 1.15, top - hang]].map(([o, y]) => new Vector3(c * o, y, s * o)));
      return { rib, blades: leaflets(rib, c, s, tall) };
    };
    const fits = ({ blades }: { blades: Vector3[] }): boolean => blades.every((p) => p.x > x0 + clear && p.x < x1 - clear && p.z > z0 + clear && p.z < z1 - clear);
    let grown = grow(1);
    if (!fits(grown)) {
      let lo = 0, hi = 1;
      for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; if (fits(grow(mid))) lo = mid; else hi = mid; }
      grown = grow(lo);
    }
    add(g, new TubeGeometry(grown.rib, 12, 0.0045, 5), stem, { cast: false });
    for (const p of grown.blades) pos.push(p.x, p.y, p.z);
  }
  const blades = new BufferGeometry();
  blades.setAttribute('position', new Float32BufferAttribute(pos, 3)); blades.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  blades.computeVertexNormals();
  add(g, blades, leaf);
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.38, d: 0.38, h: 0.7 }], seats: [] };
}
/** A palm leaf's leaflets along its rib, which runs out toward (c, s): in pairs, longest two thirds of the way along, drooping at their tips. Corners of triangles. */
function leaflets(rib: CatmullRomCurve3, c: number, s: number, tall: number): Vector3[] {
  const corners: Vector3[] = [];
  for (let k = 0; k < 17; k++) for (const side of [-1, 1]) {
    const u = 0.34 + (k / 16) * 0.655, at = rib.getPointAt(u), to = rib.getTangentAt(u), across = new Vector3(-s, 0, c).multiplyScalar(side), l = 0.2 * tall * Math.sin(Math.min(1, 0.22 + (k / 16) * 0.9) * Math.PI) ** 0.7 + 0.03;
    const dir = across.multiplyScalar(0.8).addScaledVector(to, 0.62).normalize(), mid = at.clone().addScaledVector(dir, l * 0.5).add(new Vector3(0, 0.012, 0)), tip = at.clone().addScaledVector(dir, l).add(new Vector3(0, -0.05 * tall, 0)), w = to.clone().multiplyScalar(0.0125);
    const a1 = mid.clone().add(w), b1 = mid.clone().sub(w);
    corners.push(at, a1, b1, a1, tip, b1);
  }
  return corners;
}
let green: MeshStandardMaterial | null = null;
const palmLeaf = (): MeshStandardMaterial => green ??= new MeshStandardMaterial({ color: 0x3f6b35, roughness: 0.55, side: DoubleSide, envMapIntensity: 1.5 });

/**
 * A hall tree in bent beech, as Vienna made them: a turned pole on four bowed legs, eight hooks in long double curves with a
 * brass ball on each end, and a ring low down for umbrellas over a brass tray. Somebody has left a coat, two hats and a cane.
 */
export function hatStand(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(0x4c2c17, 0.95), { brass } = mats, TAU = Math.PI * 2;
  const bent = (p: number[][], r: (u: number) => number, side: Vector3, steps = 26): void => { add(g, drawn(new CatmullRomCurve3(p.map(([x, y, z]) => new Vector3(x, y, z))), side, r, steps, 10), wood); };
  add(g, turned([[0, 0.16], [0.02, 0.165], [0.03, 0.2], [0.022, 0.235], [0.026, 0.25], [0.026, 0.27], [0.0195, 0.29], [0.0195, 0.6], [0.0255, 0.615], [0.0255, 0.635], [0.0195, 0.65], [0.0175, 1.4], [0.0255, 1.415], [0.028, 1.44], [0.028, 1.6], [0.0255, 1.625], [0.018, 1.64], [0.016, 1.74], [0.024, 1.755], [0.026, 1.775], [0.014, 1.795], [0.012, 1.81], [0.026, 1.835], [0.031, 1.865], [0.024, 1.895], [0.01, 1.915], [0.008, 1.93], [0, 1.95]], 24), wood);
  for (const y of [0.625, 1.42, 1.62]) add(g, new TorusGeometry(0.0262, 0.0028, 6, 28).rotateX(Math.PI / 2), brass, { y, cast: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a), at = (o: number, y: number): number[] => [c * o, y, s * o], side = new Vector3(-s, 0, c);
    // Each leg bows out from the pole, turns in under the ring, and kicks out to a pad foot.
    bent([at(0.024, 0.56), at(0.075, 0.54), at(0.15, 0.44), at(0.172, 0.31), at(0.16, 0.18), at(0.185, 0.07), at(0.245, 0.016)], (u) => 0.0145 - 0.002 * u, side, 34);
    add(g, turned([[0, 0], [0.019, 0], [0.021, 0.006], [0.017, 0.013], [0, 0.016]], 14), wood, { x: c * 0.25, z: s * 0.25 });
  }
  add(g, new TorusGeometry(0.187, 0.0115, 10, 56).rotateX(Math.PI / 2), wood, { y: 0.6 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4 + Math.PI / 4; add(g, new CylinderGeometry(0.0065, 0.0065, 0.165, 8).rotateZ(Math.PI / 2), wood, { x: Math.cos(a) * 0.104, y: 0.6, z: Math.sin(a) * 0.104, ry: -a, cast: false }); }
  // Eight hooks: the four long ones for hats stand up, the four between them for coats hang lower.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a), at = (o: number, y: number): number[] => [c * o, y, s * o], side = new Vector3(-s, 0, c), hats = i % 2 === 0;
    bent(hats ? [at(0.02, 1.46), at(0.075, 1.5), at(0.14, 1.49), at(0.19, 1.53), at(0.2, 1.6), at(0.172, 1.655), at(0.182, 1.7)] : [at(0.02, 1.6), at(0.06, 1.56), at(0.085, 1.47), at(0.125, 1.425), at(0.165, 1.445), at(0.168, 1.49)], (u) => 0.0125 - 0.0035 * u, side, 30);
    const [ox, oy] = hats ? [0.183, 1.706] : [0.168, 1.497];
    add(g, new SphereGeometry(0.0135, 14, 10), brass, { x: c * ox, y: oy, z: s * ox, cast: false });
  }
  // The tray for the drips.
  add(g, turned([[0, 0.062], [0.115, 0.062], [0.128, 0.066], [0.137, 0.086], [0.142, 0.089], [0.144, 0.086], [0.134, 0.06], [0.118, 0.054], [0, 0.054]], 40), brass, { cast: false });

  const hat = (i: number, felt: Material, band: Material, crown: [number, number][], brim: number, curl: number, tilt: number): void => {
    const a = (i / 8) * TAU + 0.4, h = new Group(), out = new Group();
    out.rotation.y = -a; h.position.set(0.168, 1.665, 0); h.rotation.z = -tilt;
    add(h, finer(turned([[brim - 0.002, curl - 0.003], [brim + 0.002, curl], [brim - 0.001, curl + 0.0025], [brim - 0.028, 0.003], [crown[0][0] + 0.004, 0.003], ...crown], 40), 4), felt);
    add(h, finer(turned([[crown[0][0] - 0.004, 0], [brim - 0.028, 0], [brim - 0.002, curl - 0.003]], 40), 4), felt, { cast: false });
    add(h, new CylinderGeometry(crown[0][0] + 0.0012, crown[0][0] + 0.0026, 0.028, 40, 1, true), band, { y: 0.02, cast: false });
    out.add(h); g.add(out);
  };
  hat(2, mats.felt(0x191619), mats.felt(0x3a3338), [[0.088, 0.004], [0.091, 0.04], [0.087, 0.075], [0.07, 0.102], [0.04, 0.116], [0, 0.12]], 0.132, 0.016, 0.28);
  hat(6, mats.straw, mats.felt(0x23335c), [[0.09, 0.003], [0.09, 0.07], [0.086, 0.076], [0, 0.077]], 0.142, 0.002, 0.3);
  overcoat(mats, g, 7 / 8 * TAU + 0.4);
  // Two umbrellas, rolled, and a cane with a brass knob, leaning in the ring.
  for (const [a, cloth] of [[1.15, PALETTE.soot], [4.2, PALETTE.green]] as const) {
    const u = new Group();
    u.position.set(Math.cos(a) * 0.085, 0.066, Math.sin(a) * 0.085); u.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    add(u, turned([[0, 0], [0.004, 0.002], [0.005, 0.05], [0.012, 0.06], [0.026, 0.3], [0.03, 0.5], [0.024, 0.62], [0.012, 0.66], [0, 0.665]], 9), mats.felt(cloth));
    add(u, new TubeGeometry(new CatmullRomCurve3([[0, 0.64], [0, 0.79], [0.008, 0.835], [0.036, 0.856], [0.063, 0.832], [0.067, 0.8]].map(([x, y]) => new Vector3(x, y, 0))), 24, 0.009, 10), mats.wood(PALETTE.oak, 0.9));
    add(u, new CylinderGeometry(0.0108, 0.0108, 0.02, 14), brass, { y: 0.7, cast: false });
    g.add(u);
  }
  const cane = new Group(), ca = 5.5;
  cane.position.set(Math.cos(ca) * 0.08, 0.066, Math.sin(ca) * 0.08); cane.rotation.set(Math.sin(ca) * 0.13, 0, -Math.cos(ca) * 0.13);
  add(cane, turned([[0, 0], [0.0065, 0.001], [0.007, 0.03], [0.0075, 0.031], [0.0095, 0.82], [0, 0.82]], 14), mats.wood(PALETTE.soot, 0.95));
  add(cane, turned([[0, 0.815], [0.0115, 0.816], [0.0115, 0.835], [0.009, 0.842], [0.019, 0.858], [0.0215, 0.876], [0.016, 0.893], [0, 0.898]], 18), brass);
  g.add(cane);
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.46, d: 0.46, h: 1.9 }], seats: [] };
}

/** A heavy overcoat hung by its loop from the hook at angle `a`: folded in on itself by its own weight, a velvet collar at the top. */
function overcoat(mats: Materials, g: Group, a: number): void {
  const coat = new Group(), cloth = mats.felt(0x3a3f4b), N = 96, M = 34, TOP = 1.45, LONG = 0.98, pos: number[] = [], uv: number[] = [], idx: number[] = [], ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
  coat.rotation.y = -a;
  // One closed skin: a flattened round, gathered at the loop and falling into deep folds, the front edges lapped on the outside.
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const k = j / M, q = (i / N) * Math.PI * 2, wide = 0.03 + 0.105 * ease(k / 0.12) ** 0.7 + 0.055 * k, deep = 0.02 + 0.042 * ease(k / 0.13) + 0.026 * k;
    const fold = 1 + (0.13 * Math.sin(q * 7 + 0.8 + k) + 0.07 * Math.sin(q * 11 + 2)) * ease((k - 0.08) / 0.5);
    pos.push(0.16 + Math.sin(q) * deep * fold, TOP - k * LONG + 0.012 * Math.sin(q * 3) * k, Math.cos(q) * wide * fold); uv.push((i / N) * 3, k * 4);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i; idx.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
  const skin = new BufferGeometry();
  skin.setAttribute('position', new Float32BufferAttribute(pos, 3)); skin.setAttribute('uv', new Float32BufferAttribute(uv, 2)); skin.setIndex(idx); skin.computeVertexNormals();
  add(coat, skin, cloth);
  // The sleeves hang straight down at either side, their cuffs turned back.
  for (const s of [-1, 1]) {
    const way = new CatmullRomCurve3([[0.162, 1.405, s * 0.05], [0.168, 1.375, s * 0.098], [0.182, 1.27, s * 0.142], [0.19, 1.05, s * 0.158], [0.196, 0.82, s * 0.154]].map(([x, y, z]) => new Vector3(x, y, z)));
    add(coat, finer(drawn(way, new Vector3(1, 0, 0), (u, q) => (0.05 - 0.011 * u + 0.004 * Math.sin(q * 2 + u * 9)) * (0.35 + 0.65 * ease(u / 0.2)), 26, 18), 6), cloth);
    add(coat, turned([[0.036, 0], [0.043, 0.002], [0.0445, 0.06], [0.041, 0.063]], 22), cloth, { x: 0.1965, y: 0.806, z: s * 0.154 });
    for (let b = 0; b < 2; b++) add(coat, new SphereGeometry(0.0065, 10, 8), mats.bakelite, { x: 0.241, y: 0.83 + b * 0.02, z: s * 0.154, cast: false });
  }
  add(coat, finer(drawn(new CatmullRomCurve3([[0.115, 1.435, -0.06], [0.175, 1.43, -0.05], [0.2, 1.425, 0], [0.175, 1.43, 0.05], [0.115, 1.435, 0.06]].map(([x, y, z]) => new Vector3(x, y, z))), new Vector3(0, 1, 0), (_u, q) => 0.014 + 0.014 * Math.abs(Math.cos(q)), 26, 12), 6), mats.felt(0x17161a));
  g.add(coat);
}

/** A small round table at a sofa's arm. `with_` says what is on it: popcorn and two colas' worth of glasses, or champagne. */
export function sideTable(mats: Materials, holds: 'popcorn' | 'champagne'): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), TOP = 0.56, { bottles, crystal } = glassware();
  add(g, turned([[0, 0.1], [0.018, 0.1], [0.03, 0.115], [0.032, 0.15], [0.02, 0.17], [0.016, 0.2], [0.026, 0.26], [0.028, 0.3], [0.016, 0.38], [0.014, 0.48], [0.024, 0.51], [0.05, 0.535], [0, 0.536]], 20), wood);
  add(g, turned([[0, 0.535], [0.16, 0.536], [0.184, 0.541], [0.19, 0.55], [0.187, TOP + 0.006], [0.18, TOP + 0.008], [0.174, TOP], [0, TOP]], 40), wood);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, way = new CatmullRomCurve3([[0.02, 0.13], [0.06, 0.135], [0.1, 0.09], [0.13, 0.035], [0.17, 0.012]].map(([o, y]) => new Vector3(Math.cos(a) * o, y, Math.sin(a) * o)));
    add(g, drawn(way, new Vector3(-Math.sin(a), 0, Math.cos(a)), (u) => (0.017 - 0.007 * u) * Math.sqrt(Math.max(0.001, 1 - Math.max(0, (u - 0.9) / 0.1) ** 2)), 14, 8), wood);
  }
  if (holds === 'popcorn') {
    // A striped paper box, and popcorn heaped over its top.
    const box = new Group(), red = mats.felt(0x9c1f1f), r = seeded(7);
    box.position.set(-0.05, TOP, 0.02); box.rotation.y = 0.3;
    for (let side = 0; side < 4; side++) for (let i = 0; i < 6; i++) {
      const s = new Group();
      s.rotation.y = side * Math.PI / 2;
      add(s, pad(0.0185, 0.17, 0.002, 0.0005, 0, (p) => { const k = 0.8 + 0.2 * (p.y / 0.17 + 0.5); p.x = (p.x + (i - 2.5) * 0.0185) * k; p.z += 0.0545 * k; }, 1, [0.5, 0.05, 0.5]), i % 2 ? red : mats.paper, { y: 0.085, cast: false });
      box.add(s);
    }
    const corn = mats.felt(0xf3e2b0), puff = new SphereGeometry(0.0105, 6, 5);
    for (let i = 0; i < 70; i++) { const a = r() * 6.283, o = Math.sqrt(r()) * 0.05; add(box, puff, corn, { x: Math.cos(a) * o, y: 0.166 + (0.05 - o) * 0.75 + r() * 0.008, z: Math.sin(a) * o, cast: false }); }
    g.add(box);
    add(g, puff, corn, { x: 0.05, y: TOP + 0.009, z: 0.09, cast: false }); add(g, puff, corn, { x: 0.075, y: TOP + 0.009, z: 0.06, cast: false });
    bottle(mats, g, 1, bottles[1], 0.08, TOP, -0.06, 0.2);
  } else {
    add(g, turned([[0, 0.004], [0.05, 0.004], [0.052, 0], [0.06, 0.004], [0.076, 0.14], [0.082, 0.146], [0.077, 0.15], [0.07, 0.14], [0.056, 0.02]], 24), mats.brass, { x: -0.05, y: TOP });
    const b = new Group();
    b.position.set(-0.05, TOP + 0.03, 0); b.rotation.z = 0.24;
    bottle(mats, b, 3, bottles[0], 0, 0, 0);
    g.add(b);
    for (const [x, z] of [[0.08, 0.06], [0.1, -0.055]]) {
      add(g, turned(COUPE, 18), crystal, { x, y: TOP + 0.001, z, cast: false });
      add(g, turned([[0, 0.084], [0.018, 0.085], [0.037, 0.098], [0.038, 0.1], [0, 0.1]], 16), mats.glow(0xc98a2c, 0.35), { x, y: TOP + 0.001, z, cast: false });
    }
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.36, d: 0.36, h: TOP }], seats: [] };
}

/** Velvet curtains drawn across a window `w` wide, from a moulded pelmet `top` high down to `foot`. The wall is at z = 0; faces +Z. */
export function drawnCurtains(mats: Materials, g: Group, w: number, top: number, foot = 0.02): void {
  const cloth = mats.velvet(PALETTE.oxblood), wood = mats.wood(PALETTE.mahogany, 0.9), gold = mats.felt(PALETTE.mustard), half = w / 2;
  for (const s of [-1, 1]) {
    add(g, drape(half + 0.03, top - foot, Math.round(half / 0.105), 0.034, 0.02), cloth, { x: s * half / 2, y: top, z: 0.125 + s * 0.012 });
    // A band of gold braid near the hem.
    add(g, drape(half + 0.03, 0.03, Math.round(half / 0.105), 0.034, 0), gold, { x: s * half / 2, y: foot + 0.14, z: 0.131 + s * 0.012, cast: false });
  }
  add(g, rbox(w + 0.12, 0.2, 0.2, 0.006), wood, { y: top + 0.03, z: 0.1 });
  add(g, mould(w + 0.12, 0.2, [[0, top + 0.08], [0.012, top + 0.092], [0.016, top + 0.11], [0.034, top + 0.122], [0.04, top + 0.136], [-0.1, top + 0.137]]), wood, { z: 0.1 });
  add(g, mould(w + 0.12, 0.2, [[0, top - 0.072], [0.008, top - 0.066], [0.008, top - 0.052], [0, top - 0.046]]), mats.brass, { z: 0.1, cast: false });
}
