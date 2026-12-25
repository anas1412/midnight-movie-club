import { bake, type Baked } from './bake';
import { TileNoise } from './noise';

/**
 * A painted ceiling and its mouldings: distemper, brushed on flat and even, with the faint tooth of the
 * plaster under it and hardly a shade between one yard and the next. One tile is 2 m.
 */
export function distemper(size = 512): Baked {
  const noise = new TileNoise(78);
  return bake(size, (u, v, t) => {
    const tooth = noise.fbm(u, v, 96, 96, 2), broad = noise.fbm(u, v, 3, 3, 2);
    const lum = 0.8 + (tooth - 0.5) * 0.035 + (broad - 0.5) * 0.04;
    t.r = lum; t.g = lum * 0.95; t.b = lum * 0.85;
    t.h = tooth;
    t.rough = 0.92;
  }, 0.12);
}

/** Weathered plaster, for the stone outside. One tile is 2 m. */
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
