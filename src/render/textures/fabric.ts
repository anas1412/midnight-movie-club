import { bake, type Baked } from './bake';
import { TileNoise } from './noise';

/**
 * Woven or napped cloth. Near-white so the material's colour tints it.
 * `nap` 0 gives a visible weave; 1 gives a soft pile like velvet or felt.
 */
export function cloth(nap: number, seed: number, size = 256): Baked {
  const noise = new TileNoise(seed);
  const threads = 48;
  return bake(size, (u, v, t) => {
    const warp = 0.5 + 0.5 * Math.sin(u * threads * Math.PI * 2);
    const weft = 0.5 + 0.5 * Math.sin(v * threads * Math.PI * 2);
    const weave = ((Math.floor(u * threads) + Math.floor(v * threads)) % 2 ? warp : weft) * (1 - nap);
    const fuzz = noise.fbm(u, v, 96, 96, 2);
    const crush = noise.fbm(u, v, 5, 5, 3);
    const lum = 0.78 + weave * 0.14 + fuzz * 0.12 * nap + (crush - 0.5) * 0.22 * nap;
    t.r = t.g = t.b = lum;
    t.h = weave * 0.7 + fuzz * 0.5 * nap + crush * 0.2;
    t.rough = 0.82 + fuzz * 0.15 - crush * 0.1 * nap;
  }, 0.4);
}

/**
 * Upholstery hide: small pebbles with fine creases between them. Its wear is faint: a repeat is a hand wide, and
 * anything broader than a pebble shows across a sofa as a chequer.
 */
export function hide(size = 256): Baked {
  const noise = new TileNoise(83), cells = 26, at: [number, number][] = [];
  // One pebble to a square of the grid, off its middle by a fixed scatter.
  for (let i = 0; i < cells * cells; i++) { const a = Math.sin(i * 127.1 + 3.7) * 43758.5453, b = Math.sin(i * 269.5 + 1.3) * 24634.6345; at.push([a - Math.floor(a), b - Math.floor(b)]); }
  return bake(size, (u, v, t) => {
    const x = u * cells, y = v * cells, cx = Math.floor(x), cy = Math.floor(y);
    let near = 9, next = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [ox, oy] = at[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
      const d = Math.hypot(cx + i + 0.15 + ox * 0.7 - x, cy + j + 0.15 + oy * 0.7 - y);
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    const crease = Math.min(1, (next - near) * 3.2), worn = noise.fbm(u, v, 3, 3, 3);
    const lum = 0.7 + crease * 0.12 + (worn - 0.5) * 0.05;
    t.r = t.g = t.b = lum;
    t.h = crease;
    t.rough = 0.44 + (1 - crease) * 0.22 + (0.5 - worn) * 0.05;
  }, 0.8);
}

/** Woven straw for the boater: tight diagonal plait. */
export function straw(size = 256): Baked {
  const noise = new TileNoise(41);
  return bake(size, (u, v, t) => {
    const a = 0.5 + 0.5 * Math.sin((u + v) * 40 * Math.PI * 2);
    const b = 0.5 + 0.5 * Math.sin((u - v) * 40 * Math.PI * 2);
    const plait = Math.max(a, b);
    const tone = noise.fbm(u, v, 12, 12, 3);
    const lum = 0.7 + plait * 0.22 + tone * 0.1;
    t.r = lum; t.g = lum * 0.95; t.b = lum * 0.8;
    t.h = plait;
    t.rough = 0.6 + (1 - plait) * 0.25;
  }, 2);
}
