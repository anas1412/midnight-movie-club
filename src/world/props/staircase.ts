import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group } from 'three';
import { add, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';

/** Half the width of the stair carpet, and how far its two gold lines are in from its edges. */
const HALF = 0.32, LINE = 0.045;

/** A strip of carpet from `x0` to `x1`, laid along points [how far along, how high]. */
function strip(points: [number, number][], x0: number, x1: number, lift = 0): BufferGeometry {
  const pos: number[] = [], uv: number[] = [];
  let run = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [s, y] = points[i], [t, u] = points[i + 1], l = Math.hypot(t - s, u - y), ny = ((t - s) / l) * lift, nz = (-(u - y) / l) * lift;
    const a = [x0, y + ny, s + nz], b = [x1, y + ny, s + nz], c = [x1, u + ny, t + nz], d = [x0, u + ny, t + nz];
    pos.push(...a, ...d, ...c, ...a, ...c, ...b);
    uv.push(x0, run, x0, run + l, x1, run + l, x0, run, x1, run + l, x1, run);
    run += l;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Lays carpet, with its two gold lines. */
function lay(mats: Materials, g: Group, points: [number, number][], half = HALF): void {
  add(g, strip(points, -half, half), mats.velvet(PALETTE.oxblood), { cast: false });
  for (const s of [-1, 1]) add(g, strip(points, s * (half - LINE) - 0.008, s * (half - LINE) + 0.008, 0.0015), mats.felt(PALETTE.mustard), { cast: false });
}

/**
 * One flight: `steps` oak treads with rounded nosings on solid risers, down to `foot` under its bottom step.
 * Red carpet runs down the middle over treads and risers both, held in each corner by a brass rod.
 * It climbs along +z from the origin, `wide` across.
 */
export function flight(mats: Materials, g: Group, steps: number, rise: number, going: number, wide: number, foot = 0): void {
  const tread = mats.wood(PALETTE.oak, 0.8), side = mats.wood(PALETTE.walnut), way: [number, number][] = [[0, 0.004]];
  const rod = new CylinderGeometry(0.0065, 0.0065, HALF * 2 + 0.09, 8).rotateZ(Math.PI / 2), end = turned([[0, 0], [0.011, 0.002], [0.012, 0.01], [0.006, 0.017], [0, 0.02]], 10);
  for (let i = 0; i < steps; i++) {
    const top = (i + 1) * rise, z = i * going;
    add(g, worldUV(new BoxGeometry(wide, top - foot, going).translate(0, (top + foot) / 2, z + going / 2)), side);
    add(g, rbox(wide + 0.02, 0.032, going + 0.026, 0.012), tread, { y: top - 0.013, z: z + going / 2 - 0.013 });
    add(g, rbox(wide, 0.014, 0.012, 0.004), side, { y: top - 0.034, z: z - 0.005, cast: false });
    // Up the riser, round the nosing, and back along the tread.
    way.push([z - 0.007, top - rise + 0.012], [z - 0.007, top - 0.034], [z - 0.032, top - 0.03], [z - 0.037, top - 0.013], [z - 0.03, top + 0.004], [z - 0.018, top + 0.009], [z + going - 0.008, top + 0.009]);
    add(g, rod, mats.brass, { y: top - rise + 0.017, z: z - 0.014, cast: false });
    for (const s of [-1, 1]) add(g, end, mats.brass, { x: s * (HALF + 0.043), y: top - rise + 0.017, z: z - 0.014, rz: -s * Math.PI / 2, cast: false });
  }
  way.push([steps * going, steps * rise + 0.009]);
  lay(mats, g, way.slice(1));
}

/** The carpet's turn on the landing, `y` high: in along +z on the line `x`, out along -x on the line `z`. */
export function turning(mats: Materials, g: Group, x: number, z: number, y: number, z0: number, x0: number): void {
  const red = mats.velvet(PALETTE.oxblood), gold = mats.felt(PALETTE.mustard), at = HALF - LINE;
  const flat = (a: number, b: number, c: number, d: number, mat: typeof red, lift = 0): void => {
    const p = strip([[c, y + lift], [d, y + lift]], a, b);
    add(g, p, mat, { cast: false });
  };
  flat(x - HALF, x + HALF, z0, z + HALF, red);
  flat(x0, x - HALF, z - HALF, z + HALF, red);
  flat(x + at - 0.008, x + at + 0.008, z0, z + at + 0.008, gold, 0.0015); flat(x0, x + at, z + at - 0.008, z + at + 0.008, gold, 0.0015);
  flat(x - at - 0.008, x - at + 0.008, z0, z - at + 0.008, gold, 0.0015); flat(x0, x - at, z - at - 0.008, z - at + 0.008, gold, 0.0015);
}
