import { CylinderGeometry, Group, SpotLight, type Object3D, type Texture } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { PANELLING, type Box } from './colliders';
import { ARCH, GROUND_FLOOR, HALL, PARTITION } from './layout';
import { PALETTE } from './prop';
import { BAR, bar, bentwood, cardTable, stool } from './props/bar';
import { bookshelf, bookTable } from './props/bookshelf';
import { wingback } from './props/chairs';
import { carpet, LAID, type CarpetImages } from './props/carpets';
import { drawnCurtains, palm } from './props/comforts';
import type { Bulb, FittingPlaces } from './props/fittings';
import { FIRE, hearth } from './props/hearth';
import { piano, pianoStool } from './props/piano';
import { AMBER } from './props/lamp';
import { reflection, roundMirror } from './props/looking-glass';
import { place, wall } from './room';

export interface Parlour {
  sconces: FittingPlaces['sconces'];
  bulbs: { bulb: Bulb; parent: Object3D }[];
  burn(time: number): void;
}

export const CARDS = { x: -3.93, z: 2.72, top: 0.7025 };
export const HEARTH = { x: GROUND_FLOOR.x0, z: -2.78 };
export const WING = { x: -2.72, z: -3.36, yaw: 0.12 }, BOOKTABLE = { x: -1.76, z: -3.68 };
export const PIANO = { x: -0.62 };
export const SHELVES = { x: GROUND_FLOOR.x0 + 0.2, z: 0.62 }, STOOL = { x: PIANO.x, z: GROUND_FLOOR.z0 + 1.0 };

export function buildParlour(mats: Materials, group: Group, boxes: Box[], seats: Seat[], carpets: CarpetImages, seenInside: Texture): Parlour {
  const reflected = reflection(seenInside);
  const { x0, x1, z0, z1 } = GROUND_FLOOR, H = HALL.height;
  const back = HALL.z0 - PARTITION, side = HALL.x0 - PARTITION;
  const arch = { w: ARCH.w, h: ARCH.h };
  for (const [length, x, z, yaw, opening, thick] of [
    [x1 - x0, (x0 + x1) / 2, z0, 0, undefined, undefined], [z1 - z0, x0, (z0 + z1) / 2, Math.PI / 2, undefined, undefined],
    [back - z0, x1, (z0 + back) / 2, -Math.PI / 2, undefined, undefined], [side - x0, (x0 + side) / 2, z1, Math.PI, undefined, undefined],
    [x1 - side, (side + x1) / 2, back, Math.PI, { x: (side + x1) / 2 - ARCH.x, ...arch }, 0.02], [z1 - back, side, (back + z1) / 2, -Math.PI / 2, undefined, 0.02],
  ] as const) {
    const w = wall(mats, length, opening, H, undefined, { thick });
    w.position.set(x, 0, z); w.rotation.y = yaw;
    group.add(w);
  }
  const trim = mats.wood(PALETTE.mahogany, 0.8), deep = PARTITION + 0.05, mid = (HALL.z0 + back) / 2;
  for (const s of [-1, 1]) add(group, rbox(0.03, ARCH.h, deep, 0.004), trim, { x: ARCH.x + s * (ARCH.w / 2 - 0.013), y: ARCH.h / 2, z: mid });
  add(group, rbox(ARCH.w, 0.03, deep, 0.004), trim, { x: ARCH.x, y: ARCH.h - 0.013, z: mid });
  for (const [z, out] of [[HALL.z0, 1], [back, -1]]) {
    for (const s of [-1, 1]) {
      add(group, rbox(0.12, ARCH.h + 0.02, 0.05, 0.012), trim, { x: ARCH.x + s * (ARCH.w / 2 + 0.05), y: ARCH.h / 2 + 0.01, z: z + out * 0.02 });
      add(group, rbox(0.15, 0.2, 0.066, 0.008), trim, { x: ARCH.x + s * (ARCH.w / 2 + 0.055), y: 0.1, z: z + out * 0.026 });
      add(group, rbox(0.022, ARCH.h, 0.02, 0.008), trim, { x: ARCH.x + s * (ARCH.w / 2 + 0.014), y: ARCH.h / 2, z: z + out * 0.047, cast: false });
    }
    add(group, rbox(ARCH.w + 0.3, 0.13, 0.05, 0.01), trim, { x: ARCH.x, y: ARCH.h + 0.06, z: z + out * 0.02 });
    add(group, rbox(ARCH.w + 0.38, 0.045, 0.1, 0.014), trim, { x: ARCH.x, y: ARCH.h + 0.145, z: z + out * 0.045 });
  }

  const into = { group, boxes, seats };
  const fire = hearth(mats);
  place(fire, HEARTH.x, HEARTH.z, Math.PI / 2, into);
  place(wingback(mats), WING.x, WING.z, WING.yaw, into);
  place(piano(mats), PIANO.x, z0, 0, into);
  place(bookTable(mats), BOOKTABLE.x, BOOKTABLE.z, 0, into);
  place(pianoStool(mats), STOOL.x, STOOL.z, Math.PI, into);
  place(bar(mats, BAR, reflected), ARCH.x, z0, 0, into);
  for (const x of [-0.62, 0.62]) place(stool(mats), ARCH.x + x, z0 + 0.83, 0, into);
  const PALM = { x: 4.115, z: -3.55 };
  place(palm(mats, { seed: 5, spread: { x0: ARCH.x + BAR.w / 2 + 0.04 - PALM.x, x1: x1 - PANELLING - PALM.x, z0: z0 + PANELLING - PALM.z } }), PALM.x, PALM.z, 0, into);
  place(palm(mats, { seed: 3, tall: 0.95, spread: { x0: x0 + PANELLING + 4.13, z0: z0 + PANELLING + 3.71, x1: 0.5, z1: 0.18 } }), -4.13, -3.71, 0, into);
  const round = roundMirror(mats, reflected);
  round.position.set(PIANO.x, 1.86, z0);
  group.add(round);
  place(bookshelf(mats), SHELVES.x, SHELVES.z, Math.PI / 2, into);
  place(cardTable(mats), CARDS.x, CARDS.z, Math.PI / 2, into);
  place(bentwood(mats, 1), CARDS.x, CARDS.z - 0.62, 0, into);
  place(bentwood(mats, -1), CARDS.x, CARDS.z + 0.62, Math.PI, into);

  const front = new Group(), street = new Group();
  front.position.set(-3.62, 0, z1); front.rotation.y = Math.PI;
  street.position.set(x0, 0, -1.25); street.rotation.y = Math.PI / 2;
  drawnCurtains(mats, front, 1.36, 2.62); drawnCurtains(mats, street, 1.36, 2.62);
  group.add(front, street);

  carpet(group, carpets, LAID.bar.which, LAID.bar.width, LAID.bar);

  const LOW = 1.72, lamp = new Group();
  lamp.position.set(CARDS.x, 0, CARDS.z);
  add(lamp, turned([[0, H - 0.03], [0.03, H - 0.028], [0.05, H - 0.012], [0.05, H]], 18), mats.brass, { cast: false });
  add(lamp, new CylinderGeometry(0.004, 0.004, H - LOW - 0.2, 6), mats.brass, { y: (H + LOW + 0.16) / 2, cast: false });
  add(lamp, turned([[0.2, LOW], [0.205, LOW + 0.006], [0.19, LOW + 0.05], [0.14, LOW + 0.105], [0.06, LOW + 0.14], [0.03, LOW + 0.145]], 32), mats.leather(0x0f3d25), { cast: false });
  add(lamp, turned([[0.03, LOW + 0.14], [0.06, LOW + 0.135], [0.138, LOW + 0.1], [0.186, LOW + 0.048], [0.2, LOW]], 32), mats.glow(0xffdca0, 0.9), { cast: false, receive: false });
  add(lamp, turned([[0, LOW + 0.13], [0.034, LOW + 0.138], [0.03, LOW + 0.16], [0.014, LOW + 0.185], [0.01, LOW + 0.2], [0, LOW + 0.2]], 16), mats.brass, { cast: false });
  add(lamp, turned([[0, LOW + 0.035], [0.022, LOW + 0.045], [0.028, LOW + 0.07], [0.016, LOW + 0.1], [0, LOW + 0.13]], 14), mats.glow(0xffe2b0, 2), { cast: false, receive: false });
  group.add(lamp);

  const spot = (parent: Object3D, at: [number, number, number], to: [number, number, number], angle: number, reach: number, colour: number, intensity: number): Parlour['bulbs'][number] => {
    const light = new SpotLight(colour, 0, reach, angle, 0.7, 2);
    light.position.set(...at); light.target.position.set(...to);
    return { bulb: { light, intensity }, parent };
  };
  return {
    sconces: [[0.62, z0, 0], [-1.72, z0, 0], [-0.55, back, Math.PI], [side, 0.62, -Math.PI / 2]],
    bulbs: [
      spot(group, [HEARTH.x + FIRE.z, FIRE.y, HEARTH.z], [HEARTH.x + 2, 0.55, HEARTH.z], 1.35, 7, 0xff8a3a, 9),
      spot(group, [HEARTH.x + 1.05, 0.5, HEARTH.z], [HEARTH.x, 0.9, HEARTH.z], 1.2, 5, 0xffa050, 2.4),
      spot(group, [CARDS.x, LOW + 0.07, CARDS.z], [CARDS.x, 0, CARDS.z], 1.12, 5, AMBER, 9),
      ...[-0.8, 0, 0.8].map((x) => spot(group, [ARCH.x + x, 2.22, z0 + 0.3], [ARCH.x + x, 1.1, z0 + 0.14], 1.1, 5, AMBER, 0.9)),
      spot(group, [ARCH.x, 2.9, z0 + 1.25], [ARCH.x, 0, z0 + 0.85], 1.1, 6, AMBER, 7),
    ],
    burn: fire.burn,
  };
}
