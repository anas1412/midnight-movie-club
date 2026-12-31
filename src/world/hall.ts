import { BoxGeometry, Group, type Object3D, type PointLight, type Texture, type Vector3 } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { atOnce } from '../core/slowly';
import { mergeSlowly } from '../render/merge';
import type { Quality } from '../render/quality';
import { shower } from '../render/shown';
import { boxAt, overlaps, PANELLING, type Bounds, type Box } from './colliders';
import { ARCH, CLOCK, DOORWAY, GAMES, GROUND_FLOOR, HALL, HALL_PALM, MIRROR, PARTITION, STAIRS, UP, WELL } from './layout';
import { raiseGames, type GamesRoom } from './games';
import { raiseParlour, HEARTH } from './parlour';
import { PALETTE, type Prop } from './prop';
import { framed, painting, type Painting, type PaintingImages } from './props/fixtures';
import { fittings, type Fittings } from './props/fittings';
import { float } from 'three/tsl';
import { carpet, LAID, type CarpetImages } from './props/carpets';
import { pierGlass, type MirrorProp } from './props/mirror';
import { clock } from './props/clock';
import { hatStand, palm } from './props/comforts';
import { DESK, hallLantern, lectern, phoneCard } from './props/entry';
import { houseBoard } from './props/houseboard';
import { phoneTable } from './props/phone';
import { flight, turning } from './props/staircase';
import { endWall, flightSide } from './props/spandrel';
import { banister, place, wall } from './room';
import { buildShop, SHOP_BOXES } from './shop';

export const HALL_BOUNDS: Bounds = {
  halfWidth: (HALL.x1 - HALL.x0) / 2, halfDepth: (HALL.z1 - HALL.z0) / 2, height: HALL.height,
  x: (HALL.x0 + HALL.x1) / 2, z: (HALL.z0 + HALL.z1) / 2, floor: 0,
};

export const GROUND_BOUNDS: Bounds = {
  halfWidth: (GROUND_FLOOR.x1 - GROUND_FLOOR.x0) / 2, halfDepth: (GROUND_FLOOR.z1 - GAMES.z0) / 2, height: HALL.height,
  x: (GROUND_FLOOR.x0 + GROUND_FLOOR.x1) / 2, z: (GAMES.z0 + GROUND_FLOOR.z1) / 2, floor: 0,
};

export const PHONE = { x: -1.9, z: HALL.z0 + 0.36, yaw: Math.PI / 4 };

export const PROPS = {
  book: { x: 1.08, z: HALL.z0 + 0.45, stand: { x: 1.08, z: HALL.z0 + 1.35, yaw: Math.PI } },
  phone: { x: PHONE.x, z: HALL.z0, stand: { x: PHONE.x, z: HALL.z0 + 1.2, yaw: Math.PI } },
  board: { x: -0.42, z: HALL.z0, stand: { x: -0.42, z: HALL.z0 + 1.45, yaw: Math.PI } },
} as const;
export type PropName = keyof typeof PROPS;
const REACH = 0.7;

function awayFrom({ x, z, stand }: (typeof PROPS)[PropName], px: number, pz: number): number {
  const dx = x - stand.x, dz = z - stand.z, along = Math.min(1, Math.max(0, ((px - stand.x) * dx + (pz - stand.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - stand.x - dx * along, pz - stand.z - dz * along);
}
export function propAt(x: number, z: number): PropName | null {
  if (z < HALL.z0) return null;
  const nearest = (Object.keys(PROPS) as PropName[]).reduce((a, b) => (awayFrom(PROPS[b], x, z) < awayFrom(PROPS[a], x, z) ? b : a));
  return awayFrom(PROPS[nearest], x, z) < REACH ? nearest : null;
}

export interface Hall {
  group: Group;
  boxes: Box[];
  seats: Seat[];
  tick(seconds: number, eye?: Vector3, guest?: { x: number; z: number }): void;
  mirror: MirrorProp;
  faces: Record<PropName, Object3D>;
  fittings: Fittings;
  games: GamesRoom;
  show(shown: boolean): void;
}

export const buildHall = (...given: Parameters<typeof raiseHall>): Hall => atOnce(raiseHall(...given));

export function* raiseHall(mats: Materials, quality: Quality, lantern: PointLight, paintings: PaintingImages, carpets: CarpetImages, seenInside: Texture): Generator<void, Hall> {
  const group = new Group();
  const { x0, x1, z0, z1, height: H } = HALL;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, width = x1 - x0, depth = z1 - z0, G = GROUND_FLOOR;

  add(group, worldUV(new BoxGeometry(G.x1 - G.x0 + 0.3, 0.1, G.z1 - G.z0 + 0.3).translate((G.x0 + G.x1) / 2, -0.05, (G.z0 + G.z1) / 2), 2), mats.floor, { cast: false });
  for (const [a, b, c, d] of [[G.x0 - 0.15, WELL.x0, G.z0 - 0.15, z1 + 0.15], [WELL.x0, x1 + 0.15, G.z0 - 0.15, WELL.z0]]) {
    add(group, worldUV(new BoxGeometry(b - a, 0.1, d - c).translate((a + b) / 2, H + 0.05, (c + d) / 2), 2), mats.plaster, { cast: false });
  }
  const door = { x: cx, w: DOORWAY.w, h: DOORWAY.h }, arch = { x: ARCH.x - cx, w: ARCH.w, h: ARCH.h };
  for (const [length, x, z, yaw, opening, solid] of [[width, cx, z1, Math.PI, door, true], [width, cx, z0, 0, arch, true], [depth, x0, cz, Math.PI / 2, undefined, true], [depth, x1, cz, -Math.PI / 2, undefined, false]] as const) {
    const w = wall(mats, length, opening, H, undefined, { solid });
    w.position.set(x, 0, z);
    w.rotation.y = yaw;
    group.add(w);
  yield;
  }
  carpet(group, carpets, LAID.hall.which, LAID.hall.width, LAID.hall);

  const boxes: Box[] = [], seats: Seat[] = [];
  yield;
  stairs(mats, group, boxes);
  yield;

  const mirror = pierGlass(mats, quality.mirror);
  mirror.object.position.set(MIRROR.x, 0, MIRROR.z);
  mirror.object.rotation.y = MIRROR.yaw;
  group.add(mirror.object);
  boxes.push(boxAt(MIRROR.x + 0.1, MIRROR.z, 0.2, 1.0, 2.3));

  const phone: Prop = phoneTable(mats);
  phone.object.position.set(PHONE.x, 0, PHONE.z);
  phone.object.rotation.y = PHONE.yaw;
  group.add(phone.object);
  boxes.push({ minX: PHONE.x - 0.31, maxX: PHONE.x + 0.31, minZ: z0, maxZ: PHONE.z + 0.31, height: phone.boxes[0].h });

  const { book, phone: card, board } = PROPS;
  lectern(mats, group, book.x, book.z);
  boxes.push({ minX: book.x - 0.31, maxX: book.x + 0.31, minZ: z0, maxZ: book.z + 0.25, height: 1.1 });
  phoneCard(mats, group, card.x, 1.42, card.z);
  const faces = {
    book: face(book.x, DESK.y + Math.cos(DESK.slope) * 0.062, book.z + 0.02 + Math.sin(DESK.slope) * 0.062, 0.4, Math.PI / 2 - DESK.slope),
    phone: face(card.x, 1.42, card.z + 0.04, 0.5),
    board: face(board.x, 1.62, board.z + 0.05, 0.9),
  };
  const houses = houseBoard(mats);
  houses.position.set(board.x, 1.62, board.z);
  yield;
  const tall = clock(mats);
  yield;
  place(tall, CLOCK.x, CLOCK.z, CLOCK.yaw, { group, boxes, seats });
  yield;
  place(hatStand(mats), -2.18, 3.6, 0, { group, boxes, seats });
  yield;
  place(palm(mats, { seed: 8, tall: 1.15, spread: { x1: STAIRS.first.x0 - HALL_PALM.x - 0.03, z1: STAIRS.second.z0 - HALL_PALM.z - 0.03 } }), HALL_PALM.x, HALL_PALM.z, 0, { group, boxes, seats });
  yield;
  yield;
  const parlour = yield* raiseParlour(mats, group, boxes, seats, carpets, seenInside), games = yield* raiseGames(mats, group, boxes, seats, carpets);

  buildShop(mats, group);
  yield;
  boxes.push(...SHOP_BOXES);

  const hang = new Group();
  hang.position.set(cx - 0.4, H, cz - 0.1);
  hallLantern(mats, hang);
  group.add(hang);
  lantern.position.set(hang.position.x, H - 0.7, hang.position.z);

  const hangs: [Painting, number, number, number, number][] = [['monalisa', x0, 1.75, 0.2, Math.PI / 2], ['wave', x0, 1.7, 3.0, Math.PI / 2], ['gothic', G.x0, 1.95, HEARTH.z, Math.PI / 2], ['cards', GAMES.door.x, 1.8, GAMES.z0, 0]];
  hangs.forEach(([which, x, y, z, yaw], i) => {
    const p = painting(mats, paintings, which, i === 1 || i === 3);
    p.position.set(x, y, z); p.rotation.y = yaw;
    group.add(p);
  });

  const lit = fittings(mats, group, {
    sconces: [[board.x - 0.88, z0, 0], [board.x + 0.88, z0, 0], [3.92, z0, 0], ...parlour.sconces, ...games.sconces],
    paintings: hangs.map(([which, x, y, z, yaw]) => ({ x, y, z, yaw, ...framed(which) })),
  }, float(1));

  const more = [...parlour.bulbs, ...games.bulbs];
  lit.bulbs.push(...more.map((b) => b.bulb));
  const { attachBulbs } = lit;
  lit.attachBulbs = () => { attachBulbs(); for (const { bulb: { light }, parent } of more) parent.add(light, light.target); };

  for (const clash of overlaps(boxes)) console.warn(`Hall layout: colliders ${clash[0]} and ${clash[1]} overlap`);
  const p = PANELLING, west = x0 - PARTITION - p, south = z0 - PARTITION - p;
  boxes.push(
    { minX: west, maxX: ARCH.x - ARCH.w / 2 + 0.03, minZ: south, maxZ: z0 + p, height: H, wall: true },
    { minX: ARCH.x + ARCH.w / 2 - 0.03, maxX: x1, minZ: south, maxZ: z0 + p, height: H, wall: true },
    { minX: west, maxX: x0 + p, minZ: south, maxZ: z1, height: H, wall: true },
    { minX: G.x0 - 0.2, maxX: GAMES.door.x - GAMES.door.w / 2 + 0.01, minZ: GAMES.z1 - p, maxZ: G.z0 + p, height: H, wall: true },
    { minX: GAMES.door.x + GAMES.door.w / 2 - 0.01, maxX: G.x1 + 0.2, minZ: GAMES.z1 - p, maxZ: G.z0 + p, height: H, wall: true },
  );
  yield;
  yield* mergeSlowly(group);
  for (const face of [houses, ...Object.values(faces)]) group.add(face);
  return {
    group, boxes, seats, mirror, faces, fittings: lit, games, show: shower(group),
    tick(seconds, eye, guest) { parlour.burn(seconds); tall.tick(new Date(), seconds); games.tick(seconds, eye, guest); },
  };
}

function face(x: number, y: number, z: number, scale: number, tilt = 0): Group {
  const f = new Group();
  f.position.set(x, y, z);
  f.rotation.x = -tilt;
  f.scale.setScalar(scale);
  f.userData.dynamic = true;
  return f;
}

function stairs(mats: Materials, g: Group, boxes: Box[]): void {
  const { first, landing, second, steps } = STAIRS;
  const rise = UP / 2 / steps;
  const tread = mats.wood(PALETTE.oak, 0.8), side = mats.wood(PALETTE.walnut), wide = first.x1 - first.x0;
  const goingA = (first.z1 - first.z0) / steps, goingB = (second.x0 - second.x1) / steps;
  const up = new Group(), on = new Group(), xa = (first.x0 + first.x1) / 2, zb = (second.z0 + second.z1) / 2;
  up.position.set(xa, 0, first.z0);
  on.position.set(second.x0, landing.y, zb); on.rotation.y = -Math.PI / 2;
  flight(mats, up, steps, rise, goingA, wide);
  flight(mats, on, steps, rise, goingB, second.z1 - second.z0, -landing.y, true);
  g.add(up, on);
  add(g, new BoxGeometry(landing.x1 - landing.x0, landing.y, landing.z1 - landing.z0).translate((landing.x0 + landing.x1) / 2, landing.y / 2, (landing.z0 + landing.z1) / 2), side);
  add(g, rbox(landing.x1 - landing.x0 + 0.02, 0.03, landing.z1 - landing.z0 + 0.02, 0.008), tread, { x: (landing.x0 + landing.x1) / 2, y: landing.y - 0.012, z: (landing.z0 + landing.z1) / 2 });
  turning(mats, g, xa, zb, landing.y + 0.009, first.z1, second.x0);
  const side1 = new Group(), side2 = new Group(), end = new Group();
  side1.position.set(first.x0, 0, first.z0); side1.rotation.y = -Math.PI / 2;
  side2.position.set(second.x0, 0, second.z0); side2.rotation.y = Math.PI;
  end.position.set(second.x1, 0, second.z0); end.rotation.y = -Math.PI / 2;
  flightSide(mats, side1, first.z1 - first.z0, 0, landing.y);
  flightSide(mats, side2, second.x0 - second.x1, landing.y, UP, HALL.height);
  endWall(mats, end, second.z1 - second.z0, HALL.height);
  g.add(side1, side2, end);
  banister(mats, g, first.x0 + 0.04, first.z0 + 0.1, first.x0 + 0.04, first.z1, rise, landing.y);
  banister(mats, g, second.x0, second.z0 + 0.04, second.x1 + 0.1, second.z0 + 0.04, landing.y, UP);
  boxes.push(boxAt((first.x0 + first.x1) / 2, (first.z0 + landing.z1) / 2, first.x1 - first.x0, landing.z1 - first.z0, UP));
  boxes.push(boxAt((second.x1 + second.x0) / 2, (second.z0 + second.z1) / 2, second.x0 - second.x1, second.z1 - second.z0, UP));
}
