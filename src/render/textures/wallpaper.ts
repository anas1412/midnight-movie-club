import { bake, type Baked } from './bake';
import { TileNoise } from './noise';

/** Aged ceiling and wall plaster. One tile is 2 m. */
export function plaster(size = 256): Baked {
  const noise = new TileNoise(77);
  return bake(size, (u, v, t) => {
    const bump = noise.fbm(u, v, 24, 24, 4);
    const stain = noise.fbm(u, v, 3, 3, 4);
    const lum = 0.74 + bump * 0.1 + (stain - 0.5) * 0.26;
    t.r = lum; t.g = lum * 0.95; t.b = lum * 0.85;
    t.h = bump;
    t.rough = 0.88;
  }, 0.4);
}
