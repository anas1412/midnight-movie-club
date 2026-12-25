import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, type Texture } from 'three';
import { hash2, TileNoise } from '../render/textures/noise';

/** The tile of fur every coat is cut from: `size` metres square, `strands` strands across, `texels` texels, `mean` its height on the whole. */
export const PELT = { size: 0.2, strands: 72, texels: 576, mean: 0.375 } as const;

let made: Texture | null = null;

/**
 * Fur seen from above, as a height map: every strand is a cone standing at a scattered place, and a
 * layer of the coat (fur.ts) shows wherever the pelt is taller than that layer. Red: height. Green:
 * the strand's own shade. Blue and alpha: slow noise, for how tufts lean. It tiles, and being a
 * texture it is filtered as it shrinks: far off the coat is soft, not a shimmer of dots.
 */
export function pelt(): Texture {
  if (made) return made;
  const { strands: n, texels: size } = PELT;
  const noise = new TileNoise(31), wrap = (i: number): number => (i + n) % n;
  // Each strand: where it stands in its cell, how tall it is, its shade.
  const strand = new Float32Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) strand.set([x + hash2(x, y + 101), y + hash2(x + 211, y), 0.5 + 0.5 * hash2(x + 17, y + 307), hash2(x + 401, y + 43)], (y * n + x) * 4);
  }
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const px = ((i + 0.5) / size) * n, py = ((j + 0.5) / size) * n, cx = Math.floor(px), cy = Math.floor(py);
      let height = 0, shade = 0.5;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const wx = wrap(cx + dx), wy = wrap(cy + dy), s = (wy * n + wx) * 4;
          // The cell may have wrapped round the tile's edge: its strand is measured where it is next door.
          const d = Math.hypot(strand[s] - wx + cx + dx - px, strand[s + 1] - wy + cy + dy - py);
          const h = strand[s + 2] * (1 - d / 0.85);
          if (h > height) { height = h; shade = strand[s + 3]; }
        }
      }
      const o = (j * size + i) * 4, u = (i + 0.5) / size, v = (j + 0.5) / size;
      data[o] = height * 255; data[o + 1] = shade * 255;
      data[o + 2] = noise.fbm(u, v, 5, 5, 3) * 255; data[o + 3] = noise.fbm(u + 0.5, v + 0.25, 7, 7, 3) * 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return (made = tex);
}
