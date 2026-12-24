import { bake, type Baked } from './bake';
import { hash2, TileNoise } from './noise';

/**
 * Granite setts, the road of a London street: one tile is 2 m square, sixteen rows of eight blocks,
 * each row set half a block along from the last. Their tops are worn round, so a lamp glints on every one.
 */
export function setts(size = 512): Baked {
  const noise = new TileNoise(103), ROWS = 16, PER_ROW = 8;
  return bake(size, (u, v, t) => {
    const row = Math.floor(v * ROWS), fy = v * ROWS - row;
    const along = u * PER_ROW + (row % 2) * 0.5, col = Math.floor(along), fx = along - col;
    const id = hash2(((col % PER_ROW) + PER_ROW) % PER_ROW, row + 5);
    // From the nearest edge, in sett heights.
    const edge = Math.min(fy, 1 - fy, Math.min(fx, 1 - fx) * (ROWS / PER_ROW));
    const top = Math.min(1, Math.max(0, (edge - 0.05) / 0.3)), dome = 1 - (1 - top) * (1 - top);
    const grit = noise.fbm(u, v, 48, 48, 2);
    const lum = (0.3 + id * 0.16 + grit * 0.12) * (0.35 + 0.65 * Math.min(1, top * 2.5));
    t.r = lum; t.g = lum * 0.99; t.b = lum * 0.98;
    t.h = dome * (0.8 + id * 0.2) + grit * 0.08;
    // Dry on top, wet in the joints: read by the wet street's glints (world/street/weather.ts).
    t.rough = 0.45 + grit * 0.25 - (1 - top) * 0.2;
  }, 3);
}

/** York stone paving: one tile is 2 m square, three courses of slabs of different lengths. */
export function flags(size = 512): Baked {
  const noise = new TileNoise(107), CUTS = [[0, 0.38, 0.72], [0.18, 0.5, 0.86], [0.06, 0.42, 0.66]];
  return bake(size, (u, v, t) => {
    const row = Math.min(2, Math.floor(v * 3)), fy = v * 3 - row, cuts = CUTS[row];
    let slab = cuts.length - 1, side = 1;
    for (let i = 0; i < cuts.length; i++) {
      if (u >= cuts[i]) slab = i;
      const d = Math.abs(u - cuts[i]);
      side = Math.min(side, d, 1 - d);
    }
    const edge = Math.min(Math.min(fy, 1 - fy) / 3, side) * 2, joint = Math.min(1, Math.max(0, (edge - 0.006) / 0.012));
    const id = hash2(slab, row + 11), grit = noise.fbm(u, v, 40, 40, 3), stain = noise.fbm(u, v, 4, 4, 3);
    const lum = (0.44 + id * 0.12 + (stain - 0.5) * 0.25 + grit * 0.08) * (0.4 + 0.6 * joint);
    t.r = lum * 1.03; t.g = lum * 0.98; t.b = lum * 0.88;
    t.h = joint * 0.7 + stain * 0.2 + grit * 0.1;
    t.rough = 0.4 + stain * 0.35;
  }, 1.6);
}

/** Welsh slates in courses, laid half over each other: one tile is 2 m square, ten courses of eight. */
export function slates(size = 256): Baked {
  const noise = new TileNoise(109), ROWS = 10, PER_ROW = 8;
  return bake(size, (u, v, t) => {
    const row = Math.floor(v * ROWS), fy = v * ROWS - row;
    const along = u * PER_ROW + (row % 2) * 0.5, col = Math.floor(along), fx = along - col;
    const id = hash2(((col % PER_ROW) + PER_ROW) % PER_ROW, row + 23);
    const gap = Math.min(1, Math.min(fx, 1 - fx) / 0.035), grit = noise.fbm(u, v, 24, 24, 2);
    const lum = (0.3 + id * 0.14 + grit * 0.08) * (0.5 + 0.5 * gap) * (fy < 0.07 ? 0.55 : 1);
    t.r = lum * 0.92; t.g = lum * 0.97; t.b = lum * 1.08;
    // Each course lies on the one below it: thickest at its lower edge, sinking under the next.
    t.h = gap * (1 - fy * 0.8) + grit * 0.05;
    t.rough = 0.5 + grit * 0.2;
  }, 2);
}

/** Clipped box and laurel: small leaves lying over each other every way. One tile is half a metre. */
export function leaves(size = 256): Baked {
  const noise = new TileNoise(113), CELLS = 11;
  return bake(size, (u, v, t) => {
    let top = 0, tone = 0, across = 0;
    const cx = Math.floor(u * CELLS), cy = Math.floor(v * CELLS);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iy = cy + dy, px = ((ix % CELLS) + CELLS) % CELLS, py = ((iy % CELLS) + CELLS) % CELLS;
      for (let k = 0; k < 2; k++) {
        const a = hash2(px + k * 31, py) * Math.PI, c = Math.cos(a), s = Math.sin(a);
        const x = u * CELLS - ix - hash2(px, py + k * 17 + 40), y = v * CELLS - iy - hash2(px + k * 13 + 60, py);
        const along = (x * c + y * s) / 0.85, over = (y * c - x * s) / 0.4;
        const inside = 1 - along * along - Math.abs(over);
        const height = inside > 0 ? 0.35 + hash2(px + k, py + 90) * 0.65 : 0;
        if (height > top) { top = height; tone = hash2(px + 7, py + k * 5); across = Math.abs(over); }
      }
    }
    const lum = top === 0 ? 0.07 : (0.22 + top * 0.3) * (0.75 + tone * 0.4) * (across < 0.07 ? 1.25 : 1);
    t.r = lum * 0.62; t.g = lum; t.b = lum * 0.5;
    t.h = top * (1 - across * 0.35);
    t.rough = 0.5 + noise.fbm(u, v, 16, 16, 2) * 0.2;
  }, 2.5);
}
