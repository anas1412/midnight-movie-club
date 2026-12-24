import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, DoubleSide, type Mesh } from 'three';
import { seeded } from '../../core/math';
import { add, finer, drape, drawn, frame, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pad } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';
import { bottle, COUPE, glassware } from './bar';

// What makes the house lived in: the clock, the palms, the hat stand, the drinks beside a sofa, curtains drawn on the street.

export interface ClockProp extends Prop {
  /** Sets the hands to the time of day, and swings the pendulum. `seconds` is a running clock. */
  tick(now: Date, seconds: number): void;
}

/** A longcase clock. It keeps the real time. Its back is on the wall at z = 0; faces +Z. */
export function clock(mats: Materials): ClockProp {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), brass = mats.brass, FACE = 1.76;
  // The base, the slim trunk, and the hood that carries the dial.
  add(g, rbox(0.46, 0.44, 0.26, 0.005), wood, { y: 0.28, z: 0.13 });
  add(g, mould(0.46, 0.26, [[0.022, 0], [0.022, 0.09], [0.012, 0.104], [0, 0.11]]), wood, { z: 0.13 });
  add(g, mould(0.36, 0.2, [[0.052, 0.49], [0.05, 0.505], [0.03, 0.515], [0.018, 0.535], [0, 0.55]]), wood, { z: 0.12 });
  add(g, frame(0.24, 0.2, [[0.03, 0], [0.03, 0.007], [0.012, 0.012], [0, 0.003], [0, -0.003]]), wood, { y: 0.3, z: 0.26, cast: false });
  // The trunk is open in front behind its door's frame: the pendulum and weights hang in the dark of it.
  add(g, rbox(0.36, 1.0, 0.02, 0.002), mats.wood(PALETTE.soot, 0.1), { y: 1.0, z: 0.012 });
  for (const s of [-1, 1]) {
    add(g, rbox(0.055, 1.0, 0.2, 0.004), wood, { x: s * 0.152, y: 1.0, z: 0.12 });
    add(g, turned([[0.012, 0.56], [0.012, 0.58], [0.008, 0.59], [0.008, 1.38], [0.012, 1.39], [0.012, 1.41]], 10), wood, { x: s * 0.176, z: 0.216, cast: false });
  }
  add(g, rbox(0.25, 0.05, 0.2, 0.004), wood, { y: 0.565, z: 0.12 }); add(g, rbox(0.25, 0.05, 0.2, 0.004), wood, { y: 1.42, z: 0.12 });
  add(g, mould(0.36, 0.2, [[0, 1.42], [0.016, 1.44], [0.022, 1.458], [0.05, 1.476], [0.056, 1.49], [0.05, 1.5], [-0.1, 1.501]]), wood, { z: 0.12 });
  add(g, rbox(0.44, 0.56, 0.24, 0.005), wood, { y: FACE + 0.01, z: 0.12 });
  for (const s of [-1, 1]) add(g, turned([[0.022, 1.5], [0.022, 1.52], [0.014, 1.532], [0.0155, 1.6], [0.013, 1.96], [0.02, 1.975], [0.022, 1.99], [0.022, 2.01]], 14), wood, { x: s * 0.2, z: 0.262 });
  add(g, mould(0.46, 0.27, [[0, 2.0], [0.01, 2.012], [0.014, 2.03], [0.036, 2.046], [0.044, 2.06], [0.044, 2.076], [-0.13, 2.077]]), wood, { z: 0.135 });
  // Two swan-necked scrolls to a brass urn in the middle.
  for (const s of [-1, 1]) {
    const way = new CatmullRomCurve3([[0.25, 2.085], [0.19, 2.1], [0.13, 2.155], [0.08, 2.2], [0.05, 2.19]].map(([x, y]) => new Vector3(s * x, y, 0.24)));
    add(g, drawn(way, new Vector3(0, 0, 1), (u) => 0.024 - 0.008 * u, 14, 8), wood);
    add(g, new CylinderGeometry(0.02, 0.02, 0.05, 16).rotateX(Math.PI / 2), brass, { x: s * 0.052, y: 2.19, z: 0.245, cast: false });
    add(g, rbox(0.23, 0.05, 0.03, 0.004), wood, { x: s * 0.13, y: 2.1, z: 0.22 });
  }
  add(g, turned([[0, 2.08], [0.024, 2.08], [0.02, 2.1], [0.01, 2.12], [0.024, 2.14], [0.032, 2.165], [0.02, 2.19], [0.008, 2.2], [0.01, 2.22], [0, 2.26]], 16), brass, { z: 0.23 });
  // The dial: cream enamel in a brass bezel, twelve batons, longer at the quarters.
  const z = 0.243;
  add(g, new CylinderGeometry(0.152, 0.152, 0.006, 48).rotateX(Math.PI / 2), mats.paper, { y: FACE, z, cast: false });
  add(g, new TorusGeometry(0.158, 0.011, 10, 56), brass, { y: FACE, z: z + 0.002 });
  add(g, new TorusGeometry(0.112, 0.0012, 4, 48), mats.bakelite, { y: FACE, z: z + 0.0035, cast: false });
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, hour = i % 5 === 0, long = i % 15 === 0 ? 0.034 : hour ? 0.026 : 0.006;
    add(g, rbox(hour ? 0.0075 : 0.0016, long, 0.001, 0.0002), mats.bakelite, { x: Math.sin(a) * (0.144 - long / 2), y: FACE + Math.cos(a) * (0.144 - long / 2), z: z + 0.0035, rz: -a, cast: false });
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) add(g, turned([[0, 0], [0.022, 0.001], [0.016, 0.006], [0, 0.01]], 5), brass, { x: x * 0.15, y: FACE + y * 0.155, z: 0.241, rx: Math.PI / 2, cast: false });
  const hand = (long: number, wide: number, at: number): Mesh => {
    const h = add(g, rbox(wide, long + 0.03, 0.002, 0.0007).translate(0, long / 2 - 0.015, 0), mats.iron, { y: FACE, z: at, cast: false });
    add(h, new TorusGeometry(wide * 1.4, 0.0016, 5, 14), mats.iron, { y: long * 0.72, cast: false });
    h.userData.dynamic = true;
    return h;
  };
  const hour = hand(0.082, 0.007, z + 0.0065), minute = hand(0.126, 0.005, z + 0.0095);
  add(g, new CylinderGeometry(0.007, 0.007, 0.012, 12).rotateX(Math.PI / 2), brass, { y: FACE, z: z + 0.008, cast: false });
  // Two weights on their chains, and the pendulum between them.
  for (const [x, y] of [[-0.066, 0.98], [0.066, 0.86]]) {
    add(g, turned([[0, 0], [0.024, 0.002], [0.026, 0.01], [0.026, 0.16], [0.02, 0.17], [0, 0.174]], 18), brass, { x, y, z: 0.12 });
    add(g, new CylinderGeometry(0.0015, 0.0015, 1.4 - y - 0.17, 4), brass, { x, y: (1.4 + y + 0.17) / 2, z: 0.12, cast: false });
  }
  const swing = new Group();
  swing.position.set(0, 1.42, 0.16);
  swing.userData.dynamic = true;
  add(swing, rbox(0.008, 0.68, 0.003, 0.001), brass, { y: -0.34 });
  add(swing, turned([[0, -0.007], [0.045, -0.006], [0.052, 0], [0.045, 0.006], [0, 0.009]], 28).rotateX(Math.PI / 2), brass, { y: -0.7 });
  g.add(swing);
  return {
    object: g, boxes: [{ x: 0, z: 0.15, w: 0.52, d: 0.3, h: 2.2 }], seats: [],
    tick(now, seconds) {
      const m = now.getMinutes() + now.getSeconds() / 60;
      minute.rotation.z = -(m / 60) * Math.PI * 2;
      hour.rotation.z = -(((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2;
      swing.rotation.z = Math.sin(seconds * Math.PI) * 0.075;
    },
  };
}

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

/** A bentwood hat stand by the door: two hats, a scarf, and umbrellas in its ring. */
export function hatStand(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9), tube = (p: number[][], r: number): void => { add(g, new TubeGeometry(new CatmullRomCurve3(p.map(([x, y, z]) => new Vector3(x, y, z))), 22, r, 8), wood); };
  add(g, turned([[0.018, 0.2], [0.02, 0.6], [0.017, 1.2], [0.016, 1.74], [0.022, 1.75], [0.024, 1.77], [0.012, 1.79], [0.022, 1.81], [0.018, 1.84], [0, 1.85]], 16), wood);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a), at = (o: number, y: number): number[] => [c * o, y, s * o];
    tube([at(0.018, 0.52), at(0.03, 0.36), at(0.12, 0.3), at(0.2, 0.17), at(0.225, 0.05), at(0.255, 0.011)], 0.0115);
    // The hooks: up and over in an S, a small one under each.
    tube([at(0.016, 1.42), at(0.05, 1.5), at(0.13, 1.55), at(0.175, 1.62), at(0.15, 1.69), at(0.112, 1.67)], 0.0095);
    tube([at(0.018, 1.4), at(0.06, 1.36), at(0.11, 1.37), at(0.125, 1.42)], 0.0085);
  }
  add(g, new TorusGeometry(0.17, 0.0095, 8, 40).rotateX(Math.PI / 2), wood, { y: 0.62 });
  for (let i = 0; i < 2; i++) { const a = 0.4 + i * Math.PI / 2; add(g, new CylinderGeometry(0.006, 0.006, 0.34, 6).rotateZ(Math.PI / 2), wood, { y: 0.62, ry: a, cast: false }); }
  add(g, turned([[0, 0.05], [0.12, 0.05], [0.135, 0.056], [0.14, 0.075], [0.136, 0.075], [0.13, 0.06], [0, 0.056]], 28), mats.brass, { cast: false });
  // A bowler and a trilby, each on a hook, and a wool scarf.
  const hat = (i: number, felt: number, band: number, crown: [number, number][], brim: number, curl: number): void => {
    const a = (i / 4) * Math.PI * 2 + 0.4, h = new Group();
    h.position.set(Math.cos(a) * 0.155, 1.655, Math.sin(a) * 0.155); h.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    add(h, finer(turned([[brim, curl], [brim + 0.004, curl + 0.004], [brim - 0.03, 0.002], ...crown], 32), 4), mats.felt(felt));
    add(h, finer(turned([[brim, curl], [brim - 0.03, -0.002], [crown[0][0] - 0.004, -0.002]].reverse() as [number, number][], 32), 4), mats.felt(felt), { cast: false });
    add(h, new CylinderGeometry(crown[0][0] + 0.001, crown[0][0] + 0.0035, 0.026, 32, 1, true), mats.felt(band), { y: 0.017, cast: false });
    g.add(h);
  };
  hat(0, 0x1a1715, 0x0c0a09, [[0.088, 0.004], [0.09, 0.05], [0.082, 0.085], [0.06, 0.108], [0.03, 0.118], [0, 0.12]], 0.135, 0.016);
  hat(1, 0x6f5a43, PALETTE.oxblood, [[0.09, 0.004], [0.086, 0.06], [0.08, 0.1], [0.066, 0.112], [0.035, 0.1], [0, 0.092]], 0.15, 0.006);
  for (const [dz, l] of [[-0.022, 0.62], [0.03, 0.5]]) {
    const a = Math.PI + 0.4, s = new Group();
    s.position.set(Math.cos(a) * 0.118, 1.43, Math.sin(a) * 0.118 + dz); s.rotation.y = -a + Math.PI / 2;
    add(s, drape(0.12, l, 2, 0.012, 0.3), mats.felt(PALETTE.oxblood), {});
    for (let k = 0; k < 9; k++) add(s, new CylinderGeometry(0.0022, 0.0016, 0.05, 4), mats.felt(PALETTE.mustard), { x: -0.052 + k * 0.013, y: -l - 0.02, cast: false });
    g.add(s);
  }
  // Two umbrellas, rolled, their crooks over the ring.
  for (const [a, cloth] of [[1.2, PALETTE.soot], [3.9, PALETTE.green]] as const) {
    const u = new Group();
    u.position.set(Math.cos(a) * 0.1, 0.07, Math.sin(a) * 0.1); u.rotation.set(Math.sin(a) * 0.075, 0, -Math.cos(a) * 0.075);
    add(u, turned([[0, 0], [0.004, 0.002], [0.005, 0.05], [0.012, 0.06], [0.027, 0.3], [0.031, 0.5], [0.024, 0.6], [0.012, 0.64], [0, 0.645]], 9), mats.felt(cloth));
    add(u, new TubeGeometry(new CatmullRomCurve3([[0, 0.62], [0, 0.78], [0.008, 0.825], [0.036, 0.845], [0.062, 0.822], [0.066, 0.79]].map(([x, y]) => new Vector3(x, y, 0))), 18, 0.0085, 8), mats.wood(PALETTE.oak, 0.9));
    add(u, new CylinderGeometry(0.0105, 0.0105, 0.018, 12), mats.brass, { y: 0.68, cast: false });
    g.add(u);
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.44, d: 0.44, h: 1.85 }], seats: [] };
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
