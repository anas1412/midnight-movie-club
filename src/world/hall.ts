import { BoxGeometry, Group, type Object3D, type PointLight } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { mergeStatic } from '../render/merge';
import type { Quality } from '../render/quality';
import { shower } from '../render/shown';
import { boxAt, overlaps, PANELLING, type Bounds, type Box } from './colliders';
import { ARCH, CLOCK, DOORWAY, GROUND_FLOOR, HALL, MIRROR, PARTITION, STAIRS, UP, WELL } from './layout';
import { buildParlour, HEARTH } from './parlour';
import { PALETTE, type Prop } from './prop';
import { framed, painting, type Painting, type PaintingImages } from './props/fixtures';
import { fittings, type Fittings } from './props/fittings';
import { float } from 'three/tsl';
import { carpet, LAID, type CarpetImages } from './props/carpets';
import { pierGlass, type MirrorProp } from './props/mirror';
import { clock } from './props/clock';
import { hatStand } from './props/comforts';
import { DESK, hallLantern, lectern, phoneCard } from './props/entry';
import { phoneTable } from './props/phone';
import { flight, turning } from './props/staircase';
import { cupboard, flightSide } from './props/spandrel';
import { banister, place, wall } from './room';

/** The hall's walls, as a walker and the camera know them. */
export const HALL_BOUNDS: Bounds = {
  halfWidth: (HALL.x1 - HALL.x0) / 2, halfDepth: (HALL.z1 - HALL.z0) / 2, height: HALL.height,
  x: (HALL.x0 + HALL.x1) / 2, z: (HALL.z0 + HALL.z1) / 2, floor: 0,
};

/** The whole ground floor, the hall and the bar round it, for whoever walks there; the walls between the two are among the hall's boxes. */
export const GROUND_BOUNDS: Bounds = {
  halfWidth: (GROUND_FLOOR.x1 - GROUND_FLOOR.x0) / 2, halfDepth: (GROUND_FLOOR.z1 - GROUND_FLOOR.z0) / 2, height: HALL.height,
  x: (GROUND_FLOOR.x0 + GROUND_FLOOR.x1) / 2, z: (GROUND_FLOOR.z0 + GROUND_FLOOR.z1) / 2, floor: 0,
};

/** Where the telephone stands, in the back corner on the left. */
export const PHONE = { x: HALL.x0 + 0.45, z: HALL.z0 + 0.5, yaw: Math.PI / 4 };

/**
 * The things in the hall a guest uses: where each stands, and where the guest stands to use it,
 * facing it. Each has a face where its brass plates hang (see ui/plates.ts).
 */
export const PROPS = {
  /** The guest book, open on a lectern against the back wall: sign it to open a room. */
  book: { x: 0.55, z: HALL.z0 + 0.45, stand: { x: 0.55, z: HALL.z0 + 1.35, yaw: Math.PI } },
  /** The telephone's card of numbers, on the back wall over it: ring a room by its code. */
  phone: { x: HALL.x0 + 0.75, z: HALL.z0, stand: { x: HALL.x0 + 0.95, z: HALL.z0 + 1.2, yaw: Math.PI } },
} as const;
export type PropName = keyof typeof PROPS;

export interface Hall {
  group: Group;
  boxes: Box[];
  /** The bar's chairs and stools. */
  seats: Seat[];
  /** Moves the fire and the clock on: `seconds` is a running clock. */
  tick(seconds: number): void;
  mirror: MirrorProp;
  /** Where each prop's plates hang: local +z out of its face, +y up it. */
  faces: Record<PropName, Object3D>;
  /** The sconces on the back wall and the picture lamps (props/fittings.ts). */
  fittings: Fittings;
  /** Shows or hides the hall: it is out of sight from the street with the door shut. */
  show(shown: boolean): void;
}

/**
 * The entrance hall, inside the front door: panelled and papered like the cinema over it, lit by
 * a lantern hanging from the ceiling. The dressing mirror is on its left wall, the telephone in
 * the far corner, and the stairs go up the right wall and back along the front, to the cinema.
 * An arch in its back wall leads to the bar (parlour.ts), which is part of the hall in all but its walls.
 */
export function buildHall(mats: Materials, quality: Quality, lantern: PointLight, paintings: PaintingImages, carpets: CarpetImages): Hall {
  const group = new Group();
  const { x0, x1, z0, z1, height: H } = HALL;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, width = x1 - x0, depth = z1 - z0, G = GROUND_FLOOR;

  add(group, worldUV(new BoxGeometry(G.x1 - G.x0 + 0.3, 0.1, G.z1 - G.z0 + 0.3).translate((G.x0 + G.x1) / 2, -0.05, (G.z0 + G.z1) / 2), 2), mats.floor, { cast: false });
  // The ceiling, round the stairwell that opens up into the cinema.
  for (const [a, b, c, d] of [[G.x0 - 0.15, WELL.x0, G.z0 - 0.15, z1 + 0.15], [WELL.x0, x1 + 0.15, G.z0 - 0.15, WELL.z0]]) {
    add(group, worldUV(new BoxGeometry(b - a, 0.1, d - c).translate((a + b) / 2, H + 0.05, (c + d) / 2), 2), mats.plaster, { cast: false });
  }
  // The front wall has the front door in it, on x = 0, and the back one the arch; each is laid out from its own middle.
  const door = { x: cx, w: DOORWAY.w, h: DOORWAY.h }, arch = { x: ARCH.x - cx, w: ARCH.w, h: ARCH.h };
  for (const [length, x, z, yaw, opening, solid] of [[width, cx, z1, Math.PI, door, true], [width, cx, z0, 0, arch, true], [depth, x0, cz, Math.PI / 2, undefined, true], [depth, x1, cz, -Math.PI / 2, undefined, false]] as const) {
    const w = wall(mats, length, opening, H, undefined, { solid });
    w.position.set(x, 0, z);
    w.rotation.y = yaw;
    group.add(w);
  }
  // A runner from the door down the hall: the Harshang carpet (props/carpets.ts).
  carpet(group, carpets, LAID.hall.which, LAID.hall.width, LAID.hall);

  const boxes: Box[] = [], seats: Seat[] = [];
  stairs(mats, group, boxes);

  const mirror = pierGlass(mats, quality.mirror);
  mirror.object.position.set(MIRROR.x, 0, MIRROR.z);
  mirror.object.rotation.y = MIRROR.yaw;
  group.add(mirror.object);
  boxes.push(boxAt(MIRROR.x + 0.1, MIRROR.z, 0.2, 1.0, 2.3));

  const phone: Prop = phoneTable(mats);
  phone.object.position.set(PHONE.x, 0, PHONE.z);
  phone.object.rotation.y = PHONE.yaw;
  group.add(phone.object);
  // Solid into the corner: nobody is to be squeezed between the table and the walls.
  boxes.push({ minX: x0, maxX: PHONE.x + 0.31, minZ: z0, maxZ: PHONE.z + 0.31, height: phone.boxes[0].h });

  const { book, phone: card } = PROPS;
  lectern(mats, group, book.x, book.z);
  boxes.push({ minX: book.x - 0.31, maxX: book.x + 0.31, minZ: z0, maxZ: book.z + 0.25, height: 1.1 });
  phoneCard(mats, group, card.x, 1.42, card.z);
  // The plates lie over the book's pages, facing up its slope, and on the card over the telephone.
  const faces = {
    book: face(book.x, DESK.y + Math.cos(DESK.slope) * 0.062, book.z + 0.02 + Math.sin(DESK.slope) * 0.062, 0.4, Math.PI / 2 - DESK.slope),
    phone: face(card.x, 1.42, card.z + 0.04, 0.5),
  };
  // A clock between the guest book and the arch, telling the real time, and a hat stand by the door.
  const tall = clock(mats);
  place(tall, CLOCK.x, CLOCK.z, 0, { group, boxes, seats });
  place(hatStand(mats), -2.18, 3.6, 0, { group, boxes, seats });
  const parlour = buildParlour(mats, group, boxes, seats, carpets);

  // The lantern over the middle of the hall, round the light that hangs in it.
  const hang = new Group();
  hang.position.set(cx - 0.4, H, cz - 0.1);
  hallLantern(mats, hang);
  group.add(hang);
  lantern.position.set(hang.position.x, H - 0.7, hang.position.z);

  // Paintings on the left wall either side of the mirror, and one over the fire in the bar.
  const hangs: [Painting, number, number, number, number][] = [['monalisa', x0, 1.75, 0.2, Math.PI / 2], ['venus', x0, 1.7, 3.0, Math.PI / 2], ['gothic', G.x0, 1.95, HEARTH.z, Math.PI / 2]];
  hangs.forEach(([which, x, y, z, yaw], i) => {
    const p = painting(mats, paintings, which, i === 1);
    p.position.set(x, y, z); p.rotation.y = yaw;
    group.add(p);
  });

  // A sconce over the telephone's side of the back wall and one by the foot of the stairs, facing the door, the bar's own, and a picture lamp over each painting:
  // lit whenever the hall is, so they glow steady.
  const lit = fittings(mats, group, {
    sconces: [[-1.2, z0, 0], [3.92, z0, 0], ...parlour.sconces],
    paintings: hangs.map(([which, x, y, z, yaw]) => ({ x, y, z, yaw, ...framed(which) })),
  }, float(1));

  lit.bulbs.push(...parlour.bulbs.map((b) => b.bulb));
  const { attachBulbs } = lit;
  lit.attachBulbs = () => { attachBulbs(); for (const { bulb: { light }, parent } of parlour.bulbs) parent.add(light, light.target); };

  for (const clash of overlaps(boxes)) console.warn(`Hall layout: colliders ${clash[0]} and ${clash[1]} overlap`);
  // The walls between the hall and the bar, clear of the panelling on both sides; they stop at the arch.
  const p = PANELLING, west = x0 - PARTITION - p, south = z0 - PARTITION - p;
  boxes.push(
    { minX: west, maxX: ARCH.x - ARCH.w / 2 + 0.03, minZ: south, maxZ: z0 + p, height: H, wall: true },
    { minX: ARCH.x + ARCH.w / 2 - 0.03, maxX: x1, minZ: south, maxZ: z0 + p, height: H, wall: true },
    { minX: west, maxX: x0 + p, minZ: south, maxZ: z1, height: H, wall: true },
  );
  mergeStatic(group);
  // The faces carry plates that change; they are kept out of the merge by being added after it.
  for (const face of Object.values(faces)) group.add(face);
  return {
    group, boxes, seats, mirror, faces, fittings: lit, show: shower(group),
    tick(seconds) { parlour.burn(seconds); tall.tick(new Date(), seconds); },
  };
}

/** A face for plates: `scale` shrinks the door-sized plates to the prop. */
function face(x: number, y: number, z: number, scale: number, tilt = 0): Group {
  const f = new Group();
  f.position.set(x, y, z);
  f.rotation.x = -tilt;
  f.scale.setScalar(scale);
  f.userData.dynamic = true;
  return f;
}

/**
 * The stairs: solid, boxed in below like a cupboard, with oak treads and a rail up the open side.
 * The first flight runs up the right wall toward the front, the landing turns in the corner, and the
 * second flight climbs back along the front wall, coming up through the cinema's stairwell.
 */
function stairs(mats: Materials, g: Group, boxes: Box[]): void {
  const { first, landing, second, steps } = STAIRS;
  const rise = UP / 2 / steps;
  const tread = mats.wood(PALETTE.oak, 0.8), side = mats.wood(PALETTE.walnut), wide = first.x1 - first.x0;
  const goingA = (first.z1 - first.z0) / steps, goingB = (second.x0 - second.x1) / steps;
  const up = new Group(), on = new Group(), xa = (first.x0 + first.x1) / 2, zb = (second.z0 + second.z1) / 2;
  up.position.set(xa, 0, first.z0);
  // The second flight climbs back along the front wall, on blocks down to the hall's floor.
  on.position.set(second.x0, landing.y, zb); on.rotation.y = -Math.PI / 2;
  flight(mats, up, steps, rise, goingA, wide);
  flight(mats, on, steps, rise, goingB, second.z1 - second.z0, -landing.y);
  g.add(up, on);
  // The landing, a block in the corner, where the carpet turns.
  add(g, new BoxGeometry(landing.x1 - landing.x0, landing.y, landing.z1 - landing.z0).translate((landing.x0 + landing.x1) / 2, landing.y / 2, (landing.z0 + landing.z1) / 2), side);
  add(g, rbox(landing.x1 - landing.x0 + 0.02, 0.03, landing.z1 - landing.z0 + 0.02, 0.008), tread, { x: (landing.x0 + landing.x1) / 2, y: landing.y - 0.012, z: (landing.z0 + landing.z1) / 2 });
  turning(mats, g, xa, zb, landing.y + 0.009, first.z1, second.x0);
  // The stairs' sides toward the hall are panelled: the first flight's, facing the room; the second's,
  // facing the back wall; and its tall end by the front door, where the cupboard under the stairs is.
  const side1 = new Group(), side2 = new Group(), end = new Group();
  side1.position.set(first.x0, 0, first.z0); side1.rotation.y = -Math.PI / 2;
  side2.position.set(second.x0, 0, second.z0); side2.rotation.y = Math.PI;
  end.position.set(second.x1, 0, second.z0); end.rotation.y = -Math.PI / 2;
  flightSide(mats, side1, first.z1 - first.z0, 0, landing.y);
  flightSide(mats, side2, second.x0 - second.x1, landing.y, UP, HALL.height);
  cupboard(mats, end, second.z1 - second.z0, HALL.height);
  g.add(side1, side2, end);
  // Rails up the open sides of both flights, and along the landing's open edge.
  banister(mats, g, first.x0 + 0.04, first.z0 + 0.1, first.x0 + 0.04, first.z1, rise, landing.y);
  banister(mats, g, second.x0, second.z0 + 0.04, second.x1 + 0.1, second.z0 + 0.04, landing.y, UP);
  // Solid to walkers: the first flight with the landing, and the second flight along the front wall.
  boxes.push(boxAt((first.x0 + first.x1) / 2, (first.z0 + landing.z1) / 2, first.x1 - first.x0, landing.z1 - first.z0, UP));
  boxes.push(boxAt((second.x1 + second.x0) / 2, (second.z0 + second.z1) / 2, second.x0 - second.x1, second.z1 - second.z0, UP));
}
