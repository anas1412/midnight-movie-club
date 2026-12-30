import { BoxGeometry, MeshStandardMaterial, type Group, type Texture } from 'three';
import { add } from '../../render/geometry';
import { loadPhotos } from '../../render/photos';

export const CARPETS = {
  rug: { file: 'carpets/cinema-rug.jpg', aspect: 1.432, upright: false },
  runner: { file: 'carpets/hall-runner.jpg', aspect: 2.559, upright: true },
  kazak: { file: 'carpets/kazak.jpg', aspect: 1.3905, upright: true },
  deerTree: { file: 'carpets/deer-tree.jpg', aspect: 1.236, upright: true },
  dagestan: { file: 'carpets/dagestan.jpg', aspect: 1.406, upright: true },
  turkmen: { file: 'carpets/turkmen.jpg', aspect: 1.303, upright: false },
  doorRug: { file: 'carpets/door-rug.jpg', aspect: 1.206, upright: false },
} as const;
export type Carpet = keyof typeof CARPETS;
export type CarpetImages = Record<Carpet, Texture>;

export const LAID = {
  hall: { which: 'kazak', width: 1.95, x: 0.5, z: 1.42, lengthwise: true },
  bar: { which: 'runner', width: 1.1, x: -0.9, z: -2.05, lengthwise: true },
  cinema: { which: 'rug', width: 4.2, x: 0, z: -0.5, lengthwise: true },
  hearth: { which: 'deerTree', width: 1.15, x: -3.2, z: -2.45 },
  nook: { which: 'dagestan', width: 1.05, x: -3.55, z: 2.2, yaw: Math.PI - 0.45 },
  blackjack: { which: 'turkmen', width: 2.55, x: -2.006, z: -9.114, lengthwise: true },
  gamesDoor: { which: 'doorRug', width: 1.25, x: 0.74, z: -5.75 },
} as const;

export function loadCarpets(base: string): Promise<CarpetImages> {
  return loadPhotos(base, Object.fromEntries(Object.entries(CARPETS).map(([which, { file }]) => [which, file])) as Record<Carpet, string>);
}

export function carpet(parent: Group, images: CarpetImages, which: Carpet, width: number, at: { x: number; z: number; lengthwise?: boolean; yaw?: number }): number {
  const length = width * CARPETS[which].aspect;
  const wool = new MeshStandardMaterial({ map: images[which], roughness: 0.95 });
  const [sx, sz] = at.lengthwise ? [length, width] : [width, length], shape = new BoxGeometry(sx, 0.016, sz);
  const long = CARPETS[which].upright ? 'z' : 'x';
  if (long !== (at.lengthwise ? 'x' : 'z')) { const uv = shape.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i)); }
  add(parent, shape, wool, { x: at.x, y: 0.008, z: at.z, cast: false }).rotation.y = at.yaw ?? 0;
  return length;
}
