import { BoxGeometry, MeshStandardMaterial, type Group, type Texture } from 'three';
import { add } from '../../render/geometry';
import { loadPhotos } from '../../render/photos';

export const CARPETS = {
  rug: { file: 'carpets/cinema-rug.jpg', aspect: 1.432, upright: false },
  runner: { file: 'carpets/hall-runner.jpg', aspect: 2.559, upright: true },
} as const;
export type Carpet = keyof typeof CARPETS;
export type CarpetImages = Record<Carpet, Texture>;

export const LAID = {
  hall: { which: 'runner', width: 1.3, x: 0.2, z: 1.85, lengthwise: false },
  bar: { which: 'runner', width: 1.1, x: -0.9, z: -2.05, lengthwise: true },
  cinema: { which: 'rug', width: 4.2, x: 0, z: -0.5, lengthwise: true },
} as const;

export function loadCarpets(base: string): Promise<CarpetImages> {
  return loadPhotos(base, { rug: CARPETS.rug.file, runner: CARPETS.runner.file });
}

export function carpet(parent: Group, images: CarpetImages, which: Carpet, width: number, at: { x: number; z: number; lengthwise?: boolean }): number {
  const length = width * CARPETS[which].aspect;
  const wool = new MeshStandardMaterial({ map: images[which], roughness: 0.95 });
  const [sx, sz] = at.lengthwise ? [length, width] : [width, length], shape = new BoxGeometry(sx, 0.016, sz);
  const long = CARPETS[which].upright ? 'z' : 'x';
  if (long !== (at.lengthwise ? 'x' : 'z')) { const uv = shape.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i)); }
  add(parent, shape, wool, { x: at.x, y: 0.008, z: at.z, cast: false });
  return length;
}
