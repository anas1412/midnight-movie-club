import { Group, Vector3 } from 'three';
import { add, rbox } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { facing, horseshoe, nails, pad, piping, plan, rim, rolled, shell } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';

/** A cabriole leg: out at the knee, in at the ankle, and round on a pad foot. Its top is at the origin, its knee toward +x+z. */
function cabriole(tall: number): ReturnType<typeof pad> {
  // Down the leg: how far out its middle stands, and how thick it is there.
  const at = [[0, 0.004, 0.036], [0.1, 0.012, 0.043], [0.22, 0.016, 0.042], [0.4, 0.006, 0.031], [0.6, -0.008, 0.021], [0.78, -0.01, 0.0165], [0.88, 0, 0.0185], [0.93, 0.012, 0.031], [0.975, 0.016, 0.035], [1, 0.016, 0.029]];
  const line = (y: number): [out: number, r: number] => {
    const t = Math.max(0, Math.min(1, -y / tall));
    let i = 1;
    while (i < at.length - 1 && at[i][0] < t) i++;
    const f = (t - at[i - 1][0]) / (at[i][0] - at[i - 1][0]);
    return [at[i - 1][1] + (at[i][1] - at[i - 1][1]) * f, at[i - 1][2] + (at[i][2] - at[i - 1][2]) * f];
  };
  return pad(2, tall, 2, 0.001, 0, (p) => {
    // Rounded from a square into a circle, and then carried along the leg's curve.
    const [out, r] = line(p.y - tall / 2), l = Math.hypot(p.x, p.z) || 1, k = Math.max(Math.abs(p.x), Math.abs(p.z)) / l;
    p.set(p.x * k * r + out, p.y - tall / 2, p.z * k * r + out);
  }, 1, [0.5, 0.014, 0.5]);
}

/** A tall wing chair in bottle-green velvet: serpentine wings, scrolled arms, a loose cushion, brass nails and cabriole legs. Faces +Z. */
export function wingback(mats: Materials): Prop {
  const g = new Group();
  const cover = mats.velvet(PALETTE.green), wood = mats.wood(PALETTE.mahogany, 0.8), brass = mats.brass;
  const FRONT = 0.38, BACK = -0.3, HALF = 0.325, RAIL = 0.24, TOP = 1.3, LEAN = 0.16;
  // The back's plane: how far behind its foot it is at a height.
  const rake = (y: number): number => BACK - Math.max(0, y - 0.4) * LEAN;

  // Legs: curved ones in front, plain square ones raked back behind.
  const leg = cabriole(RAIL + 0.01);
  for (const s of [-1, 1]) {
    add(g, leg, wood, { x: s * 0.365, y: RAIL + 0.01, z: 0.3, ry: s > 0 ? 0 : -Math.PI / 2 });
    add(g, rbox(0.045, RAIL + 0.03, 0.045, 0.006), wood, { x: s * 0.36, y: RAIL / 2, z: -0.345, rx: 0.16 });
  }
  // The seat rail, bowed a little in front, with its row of nails.
  const bow = (x: number): number => 0.022 * (1 - (x / 0.43) ** 2);
  add(g, pad(0.87, 0.17, 0.695, 0.03, 0.004, (p) => { if (p.z > 0) p.z += bow(p.x) * (p.z / 0.3475); }), cover, { y: RAIL + 0.085, z: 0.0175 });
  nails(g, brass, Array.from({ length: 15 }, (_, i) => { const x = -0.413 + i * 0.059; return new Vector3(x, RAIL + 0.022, 0.367 + bow(x)); }), new Vector3(0, 0, 1), 0.027);
  for (const s of [-1, 1]) nails(g, brass, [new Vector3(s * 0.436, RAIL + 0.022, 0.335), new Vector3(s * 0.436, RAIL + 0.022, -0.3)], new Vector3(s, 0, 0), 0.027);

  // The cushion, and the cord round it.
  const w = 0.645, h = 0.118, d = 0.6, r = 0.036;
  add(g, pad(w, h, d, r, 0.012), cover, { y: 0.438, z: 0.068 });
  for (const up of [1, -1] as const) add(g, piping(rim(w, h, d, r, up), true), cover, { y: 0.438, z: 0.068, cast: false });

  // The back: stuffed full, its top edge a long hump between two shoulders.
  const tall = TOP - 0.42, crest = (x: number): number => 0.05 * (1 - Math.min(1, Math.abs(x) / 0.37) ** 2.4);
  add(g, pad(0.74, tall, 0.13, 0.045, 0.03, (p) => {
    const up = p.y / tall + 0.5;
    p.y += crest(p.x) * up * up;
    p.x *= 0.95 + 0.05 * up;
    p.z += rake(p.y + 0.42 + tall / 2) - 0.02;
  }, 1, 0.06), cover, { y: 0.42 + tall / 2 });

  // The wings: their front edges run in a long S from the shoulders down into the arms.
  const edge = (y: number): number => {
    const t = Math.max(0, Math.min(1, (y - 0.62) / 0.64));
    return 0.15 * (1 - t) ** 3 - 0.06 + 0.075 * Math.sin(Math.min(1, t * 1.12) * Math.PI) * t - 0.26 * Math.max(0, t - 0.6) ** 1.6 * 2;
  };
  const lowest = 0.56, high = 1.29, span = high - lowest;
  for (const s of [-1, 1] as const) {
    add(g, pad(0.062, span, 2, 0.03, 0.006, (p) => {
      const y = p.y + lowest + span / 2, t = (y - lowest) / span, from = rake(y) - 0.06, k = (p.z + 1) / 2;
      // The top runs down a little toward the front.
      p.y -= 0.05 * k * t * t;
      p.z = from + (edge(y) - from) * k;
      // Opened outwards at the front, like ears.
      p.x += s * (0.035 * k * (0.4 + 0.6 * t));
    }, 1, 0.07), cover, { x: s * 0.352, y: lowest + span / 2 });
    const cord = Array.from({ length: 12 }, (_, i) => { const t = (i + 0.4) / 11.8, y = lowest + 0.06 + (span - 0.09) * t; return new Vector3(s * (0.352 + 0.035 * (0.4 + 0.6 * t) + 0.03), y - 0.05 * t * t, edge(y) - 0.006); });
    add(g, piping(cord), cover, { cast: false });
  }

  // The arms: a scroll that swings outwards to the front.
  const roll = rolled(0.4, 0.735, RAIL + 0.15, 0.05, 0.012, 0.03);
  for (const s of [-1, 1] as const) {
    const path: [number, number][] = s < 0 ? [[-HALF - 0.022, FRONT - 0.045], [-HALF - 0.006, 0.12], [-HALF, -0.1], [-HALF, -0.34]] : [[HALF, -0.34], [HALF, -0.1], [HALF + 0.006, 0.12], [HALF + 0.022, FRONT - 0.045]];
    add(g, shell(plan(path, 0.05, true), () => roll.points), cover);
    const x = s * (HALF + 0.022), z = FRONT - 0.045;
    add(g, facing(roll.points, s), cover, { x, z, cast: false });
    add(g, piping(roll.points.map(([o, y]) => new Vector3(x + s * o, y, z))), cover, { cast: false });
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.96, d: 0.92, h: 1.3 }], seats: [{ x: 0, y: 0.53, z: -0.08, tail: -1, width: 0.3, front: 0.44, arm: 0.205 }] };
}

/** A low tub chair in velvet, mustard unless told otherwise, fluted like a shell from arm to arm, on a polished plinth. Faces +Z. */
export function armchair(mats: Materials, colour: number = PALETTE.mustard): Prop {
  const g = new Group();
  const cover = mats.velvet(colour), wood = mats.wood(PALETTE.walnut, 0.9);
  const FRONT = 0.33, BACK = -0.27, HALF = 0.325, HEM = 0.13;
  const outline = horseshoe(HALF, FRONT, BACK, 0.25), length = plan(outline, 0.05).at(-1)!.s;
  // As many flutes as fit whole; each as many steps wide.
  const flutes = 19, wide = length / flutes, line = plan(outline, wide / 6);
  const inside = rolled(0.3, 0.74, HEM, 0.08, 0.02, 0.03).inside;
  // The back stands higher than the arms, in one long curve.
  const rise = (s: number): number => 0.13 * Math.sin((Math.PI * s) / length) ** 2.2;
  const section = (s: number): ReturnType<typeof rolled>['points'] => {
    // The same points for every section, stretched, so that they join up.
    const { points } = rolled(0.3, 0.74, HEM, 0.08, 0.02, 0.03), up = rise(s);
    return points.map(([o, y]) => [o + up * 0.35 * Math.max(0, (y - 0.3) / 0.44), y + up * Math.max(0, Math.min(1, (y - 0.3) / 0.36))]);
  };
  const flute = (s: number, t: number): number => 0.022 * Math.abs(Math.sin((Math.PI * s) / wide)) ** 0.5 * Math.max(0, Math.min(1, (inside + 0.24 - t) / 0.1));
  add(g, shell(line, (at) => section(at.s), flute), cover);
  for (const s of [-1, 1] as const) {
    const ends = section(0);
    add(g, facing(ends, s), cover, { x: s * HALF, z: FRONT, cast: false });
    add(g, piping(ends.map(([o, y]) => new Vector3(s * (HALF + o), y, FRONT))), cover, { cast: false });
  }
  // The front under the cushion, and the plinth the whole chair stands on.
  add(g, pad(HALF * 2 + 0.01, 0.23, 0.12, 0.03, 0.006), cover, { y: HEM + 0.115, z: FRONT - 0.05 });
  const base = plan(horseshoe(HALF + 0.12, FRONT - 0.02, BACK - 0.1, 0.3), 0.06);
  add(g, shell(base, () => [[-0.05, 0.13], [0, 0.13], [0.016, 0.118], [0.016, 0.075], [0.004, 0.06], [-0.05, 0.06]]), wood);
  add(g, rbox(HALF * 2 + 0.26, 0.07, 0.05, 0.012), wood, { y: 0.095, z: FRONT - 0.03 });
  for (const x of [-0.31, 0.31]) for (const z of [-0.23, 0.26]) add(g, rbox(0.07, 0.07, 0.07, 0.008), wood, { x, y: 0.033, z });

  const w = 0.645, h = 0.16, d = 0.62, r = 0.05;
  add(g, pad(w, h, d, r, 0.028, (p) => { if (p.z > 0) p.z += 0.03 * (1 - (p.x / (w / 2)) ** 2) * (p.z / (d / 2)); }), cover, { y: 0.44, z: 0.065 });
  for (const up of [1, -1] as const) add(g, piping(rim(w, h, d, r, up).map((p) => { if (p.z > 0) p.z += 0.03 * (1 - (p.x / (w / 2)) ** 2) * (p.z / (d / 2)); return p; }), true), cover, { y: 0.44, z: 0.065, cast: false });
  return { object: g, boxes: [{ x: 0, z: 0, w: 1.02, d: 0.96, h: 0.9 }], seats: [{ x: 0, y: 0.545, z: -0.08, tail: 1, width: 0.3, front: 0.45, arm: 0.195 }] };
}
