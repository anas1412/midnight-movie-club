import { bake, type Baked } from './bake';
import { TileNoise } from './noise';

/**
 * Clothing cloth, built the way it is woven: thread by thread, each going over or under the next as the
 * weave says. All near-white, for the garment's colour to tint. How big a tile is worn is in WEAVES (clothes.ts).
 *   Worsted and tweed are 2/2 twill, every thread over two and under two, stepping one along each row;
 *   herringbone turns the step round every few threads (https://en.wikipedia.org/wiki/Herringbone_(cloth)).
 *   Poplin is plain weave, over one and under one. Satin floats over four and under one.
 */
type Draft = (warp: number, weft: number) => boolean;
const wrap = (v: number, n: number): number => ((v % n) + n) % n;
const TWILL: Draft = (i, j) => wrap(i + j, 4) < 2;
const BONE = 12;
const HERRINGBONE: Draft = (i, j) => wrap((wrap(i, BONE * 2) < BONE ? i : -i - 1) + j, 4) < 2;
const PLAIN: Draft = (i, j) => wrap(i + j, 2) < 1;
const SATIN: Draft = (i, j) => wrap(i * 2 + j, 5) !== 0;

interface Thread { count: number; draft: Draft; seed: number; /** Shade of the threads down and across. */ warp: number; weft: number; /** How much the yarn varies, thread to thread and along it. */ slub: number; /** How far finishing has raised and matted the surface. */ nap: number; relief: number; rough: number }

function woven(o: Thread, size = 256): Baked {
  const noise = new TileNoise(o.seed), tone = Array.from({ length: o.count * 2 }, (_, k) => Math.sin(k * 127.1 + o.seed) * 0.5);
  return bake(size, (u, v, t) => {
    const x = u * o.count, y = v * o.count, i = Math.floor(x), j = Math.floor(y), up = o.draft(i, j);
    // Along the thread on top, it bows up in the middle of its float and dives at the ends.
    const across = up ? x - i - 0.5 : y - j - 0.5, along = up ? y - j - 0.5 : x - i - 0.5;
    const on = up ? [o.draft(i, j - 1), o.draft(i, j + 1)] : [!o.draft(i - 1, j), !o.draft(i + 1, j)];
    const end = along < 0 ? on[0] : on[1], dive = end ? 0 : (Math.abs(along) * 2) ** 2.5 * 0.55;
    const round = Math.sqrt(Math.max(0, 1 - (across * 1.9) ** 2)), height = round * (1 - dive);
    // The twist of the yarn, and its thick and thin places.
    const twist = 0.5 + 0.5 * Math.sin((along * 1.1 + across * 1.7) * Math.PI * 4), fuzz = noise.fbm(u, v, 64, 64, 2), slub = tone[up ? i : o.count + j] * o.slub + (noise.fbm(u, v, 6, 24, 2) - 0.5) * o.slub;
    const lum = (up ? o.warp : o.weft) * (0.72 + 0.28 * height) * (0.96 + 0.05 * twist) + slub;
    const napped = (o.warp + o.weft) * 0.46 + (fuzz - 0.5) * 0.22 + slub;
    t.r = t.g = t.b = lum + (napped - lum) * o.nap;
    t.h = (height * 0.9 + twist * 0.08) * (1 - o.nap) + fuzz * 0.6 * o.nap;
    t.rough = o.rough + (1 - height) * 0.08;
  }, o.relief);
}

export const worsted = (): Baked => woven({ count: 48, draft: TWILL, seed: 71, warp: 0.98, weft: 0.86, slub: 0.05, nap: 0.25, relief: 0.8, rough: 0.8 });
export const herringbone = (): Baked => woven({ count: 48, draft: HERRINGBONE, seed: 73, warp: 1.0, weft: 0.6, slub: 0.16, nap: 0.2, relief: 1.1, rough: 0.9 });
export const flannel = (): Baked => woven({ count: 48, draft: TWILL, seed: 79, warp: 0.97, weft: 0.82, slub: 0.09, nap: 0.66, relief: 0.8, rough: 0.92 });
export const poplin = (): Baked => woven({ count: 64, draft: PLAIN, seed: 83, warp: 0.99, weft: 0.95, slub: 0.03, nap: 0.1, relief: 0.45, rough: 0.72 });
export const satin = (): Baked => woven({ count: 60, draft: SATIN, seed: 89, warp: 0.99, weft: 0.93, slub: 0.02, nap: 0.05, relief: 0.25, rough: 0.5 });

/** Satin stitched over wadding in a lattice of diamonds: one tile is one diamond each way. */
export function quilted(size = 256): Baked {
  const noise = new TileNoise(97);
  return bake(size, (u, v, t) => {
    const d = (k: number): number => Math.abs(k - Math.round(k)), a = d(u + v), b = d(u - v), near = Math.min(a, b);
    const puff = Math.sqrt(Math.min(1, near * 3.4)), stitch = near < 0.02 ? 0.8 + 0.2 * Math.sign(Math.sin((a < b ? u - v : u + v) * Math.PI * 28)) : 1;
    t.r = t.g = t.b = (0.8 + 0.18 * puff) * stitch + (noise.fbm(u, v, 64, 64, 2) - 0.5) * 0.03;
    t.h = puff; t.rough = 0.46;
  }, 7);
}

type Dye = [number, number, number];

/** Stocking stitch: columns of little Vs, each made of two slanting legs of yarn. `ribs` sinks every other pair of columns. */
function knitted(ribs: boolean, seed: number, size = 256, COLS = 8, ROWS = 11, wool?: (col: number, row: number) => Dye): Baked {
  const noise = new TileNoise(seed);
  return bake(size, (u, v, t) => {
    const x = u * COLS, col = Math.floor(x), fx = x - col - 0.5, side = fx < 0 ? -1 : 1;
    const y = v * ROWS + Math.abs(fx) * 1.15, fy = y - Math.floor(y) - 0.5;
    // One leg of the V: a fat strand leaning in towards the bottom of the stitch.
    const px = (Math.abs(fx) - 0.25) / 0.25, py = fy / 0.5, strand = Math.sqrt(Math.max(0, 1 - px * px * 0.92)) * Math.sqrt(Math.max(0, 1 - py * py * 0.8));
    const ply = 0.5 + 0.5 * Math.sin((fy * 2.2 + side * px * 0.9) * Math.PI * 2.4), fuzz = noise.fbm(u, v, 48, 48, 2);
    const wave = ribs ? 0.5 + 0.5 * Math.tanh(3.2 * Math.sin(u * COLS * Math.PI / 2)) : 1;
    const lum = (0.55 + 0.4 * strand + 0.05 * ply + (fuzz - 0.5) * 0.16) * (0.84 + 0.16 * wave), dye = wool?.(col, wrap(Math.floor(y), ROWS));
    t.r = lum * (dye ? dye[0] : 1); t.g = lum * (dye ? dye[1] : 1); t.b = lum * (dye ? dye[2] : 1);
    t.h = strand * 0.42 * (0.4 + 0.6 * wave) + ply * 0.05 + (ribs ? wave * 0.75 : 0);
    t.rough = 0.93;
  }, ribs ? 3.2 : 2.6);
}
export const knit = (): Baked => knitted(false, 101);
export const rib = (): Baked => knitted(true, 103);

/**
 * Fair Isle, the patterned pullover of the twenties: bands of lozenges and crosses in natural wools, two
 * colours to a row, with small patterns between. 24 stitches by 32 rows, then again.
 */
const LOZENGE = [
  '.....o.....x', '....ooo...xx', '...oo.oo.xx.', '..oo...oox..', '.oo..o..oo..', 'oo..ooo..oo.', '.oo..o..oo..', '..oo...oox..', '...oo.oo.xx.', '....ooo...xx', '.....o.....x',
];
const PEERIE = ['o..o..o..o..', '.oo.oo.oo.oo', 'o..o..o..o..'];
const BLUE: Dye = [0.42, 0.55, 0.66], NAVY: Dye = [0.19, 0.24, 0.36], CREAM: Dye = [0.95, 0.89, 0.76], RUST: Dye = [0.68, 0.33, 0.2], OCHRE: Dye = [0.83, 0.64, 0.32];
export const fairisle = (): Baked => knitted(false, 107, 1024, 24, 32, (c, r) => {
  const k = c % 12;
  if (r < 11) { const on = LOZENGE[r][k]; return on === 'o' ? CREAM : on === 'x' ? OCHRE : r >= 4 && r <= 6 ? RUST : NAVY; }
  if (r === 11 || r === 15 || r === 27 || r === 31) return CREAM;
  if (r < 15) return PEERIE[r - 12][k] === 'o' ? RUST : BLUE;
  if (r < 27) return r === 21 && k % 4 === 0 ? OCHRE : BLUE;
  return PEERIE[r - 28][k] === 'o' ? NAVY : OCHRE;
});
