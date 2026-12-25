import { BoxGeometry, MeshStandardMaterial, type Group, type Texture } from 'three';
import { add } from '../../render/geometry';
import { loadPhotos } from '../../render/photos';
import { UP } from '../layout';

// The house's carpets: photographs of real ones, laid at their own proportions. Both are in the
// public domain (The Metropolitan Museum of Art, Open Access, isPublicDomain checked 2026-12-18),
// cropped to the carpet's edge, the cinema's turned to lie along the room. The hall's did not lie square in its
// picture, and ran out of it on three sides: straightened along its own stripes, and the outer one, whole down
// one side only, taken round from there.

/** Each carpet's length to its width, and whether its photograph stands upright, its long side its height. */
export const CARPETS = {
  /** Vase Carpet, Iran, 17th century, 2.08 × 1.47 m (Met 452187): crimson field, a lobed star medallion, navy border. */
  rug: { file: 'carpets/cinema-rug.jpg', aspect: 1.432, upright: false },
  /** Harshang Carpet, northwestern Iran or the Caucasus, 19th century, 6.96 × 2.69 m (Met 452024): navy field, rust border. */
  runner: { file: 'carpets/hall-runner.jpg', aspect: 2.559, upright: true },
} as const;
export type Carpet = keyof typeof CARPETS;
export type CarpetImages = Record<Carpet, Texture>;

/** Where each lies: which one, how wide (x, or z if `lengthwise`), its middle, and the height of the floor under it. */
export const LAID = {
  hall: { which: 'runner', width: 1.3, x: 0.2, z: 1.85, lengthwise: false, y: 0 },
  bar: { which: 'runner', width: 0.95, x: -0.9, z: -2.38, lengthwise: true, y: 0 },
  cinema: { which: 'rug', width: 4.2, x: 0, z: -0.5, lengthwise: true, y: UP },
} as const;
/** The floor each covers, for whoever walks on it: its middle, and its size along x and z. */
export const RUGS = Object.values(LAID).map(({ which, width, x, z, y, lengthwise }) => {
  const long = width * CARPETS[which].aspect;
  return { x, z, y, w: lengthwise ? long : width, d: lengthwise ? width : long };
});

/** Every carpet's photograph, loaded before the rooms are built. */
export function loadCarpets(base: string): Promise<CarpetImages> {
  return loadPhotos(base, { rug: CARPETS.rug.file, runner: CARPETS.runner.file });
}

/**
 * Lays a carpet `width` across in `parent` at (x, z), as long as its photograph says: its length along z, or
 * along x if `lengthwise`. Wool: no sheen. Returns its length.
 */
export function carpet(parent: Group, images: CarpetImages, which: Carpet, width: number, at: { x: number; z: number; lengthwise?: boolean }): number {
  const length = width * CARPETS[which].aspect;
  const wool = new MeshStandardMaterial({ map: images[which], roughness: 0.95 });
  const [sx, sz] = at.lengthwise ? [length, width] : [width, length], shape = new BoxGeometry(sx, 0.016, sz);
  // A box's top shows a photograph with its width along x. One whose long side lies the other way is turned a quarter round to fit.
  const long = CARPETS[which].upright ? 'z' : 'x';
  if (long !== (at.lengthwise ? 'x' : 'z')) { const uv = shape.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i)); }
  add(parent, shape, wool, { x: at.x, y: 0.008, z: at.z, cast: false });
  return length;
}
