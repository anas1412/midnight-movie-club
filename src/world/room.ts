import { BoxGeometry, ExtrudeGeometry, Group, Shape, SpotLight, Vector2, type AmbientLight, type Texture } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, turned, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { mergeStatic } from '../render/merge';
import { shower } from '../render/shown';
import type { Quality } from '../render/quality';
import { boxAt, overlaps, PANELLING, type Bounds, type Box } from './colliders';
import { CINEMA_WINDOW, COFFEE_BAR, FIXTURES, LAYOUT, POPCORN, UP, WALL, WELL } from './layout';
import { wallPieces } from './exterior';
import { PALETTE, type Prop } from './prop';
import { bookshelf } from './props/bookshelf';
import { ottoman } from './props/bar';
import type { HouseLights } from './lights';
import { framed, nightWindow, painting, projector, type Painting, type PaintingImages, type ProjectorProp } from './props/fixtures';
import { fittings, type Fittings } from './props/fittings';
import { carpet, LAID, type CarpetImages } from './props/carpets';
import { drawnCurtains, palm, sideTable } from './props/comforts';
import { dimmer } from '../render/lightmap';
import { futon } from './props/futon';
import { gramophone, type GramophoneProp } from './props/gramophone';
import { AMBER, lamp, type LampProp } from './props/lamp';
import { coffeeBar, popcornCart, type CoffeeBar } from './props/refreshments';
import { tv, type TvProp } from './props/tv';

/** The cinema, upstairs. */
export const ROOM: Bounds = { halfWidth: 4.5, halfDepth: 4, height: 3.1, floor: UP };

export interface Room {
  group: Group;
  boxes: Box[];
  seats: Seat[];
  lamps: LampProp[];
  gramophone: GramophoneProp;
  tv: TvProp;
  projector: ProjectorProp;
  coffee: CoffeeBar;
  fill: AmbientLight;
  /** The sconces, the chandelier and the picture lamps (props/fittings.ts). */
  fittings: Fittings;
  /** Shows or hides the room, all but its lights (see render/shown.ts). It is out of sight from the street. */
  show(shown: boolean): void;
  /** Keeps the corn popping; `seconds` is a running clock. */
  tick(seconds: number): void;
}

/** A doorway through a wall: centred `x` along it, `w` wide and `h` high, from the floor. */
export interface Opening { x: number; w: number; h: number }

/** The stretches of [-length/2, length/2] left either side of `gap` (from, to); all of it with no gap. */
function spans(length: number, gap: [number, number] | null): [number, number][] {
  if (!gap) return [[-length / 2, length / 2]];
  return [[-length / 2, gap[0]], [gap[1], length / 2]].filter(([a, b]) => b - a > 0.01) as [number, number][];
}

/**
 * One wall, built along +X with its face at z = 0 looking toward +Z. With an `opening`,
 * the wall stops round a doorway: the wallpaper is cut into pieces round it, and the
 * panelling, skirting and chair rail stop either side. With a `window`, the rails that would cross its
 * glass stop at its frame.
 */
export function wall(mats: Materials, length: number, opening?: Opening, H = ROOM.height, window?: Opening & { y: number }, { thick = WALL, solid = !!opening } = {}): Group {
  const g = new Group();
  const dark = mats.wood(PALETTE.walnut), trim = mats.wood(PALETTE.mahogany);
  const gap: [number, number] | null = opening ? [opening.x - opening.w / 2, opening.x + opening.w / 2] : null;
  // The plaster: whole, or the pieces either side of the doorway and the one over it. Each piece keeps the
  // texture coordinates it had as part of the whole wall, so the paper's pattern runs on unbroken across them.
  const piece = (x0: number, x1: number, y0: number, y1: number): void => {
    const geo = new BoxGeometry(x1 - x0, y1 - y0, thick).translate((x0 + x1) / 2, (y0 + y1) / 2 - H / 2, 0);
    // A solid wall casts shadows: one with a doorway in it, or between two rooms, keeps each side's light to itself.
    add(g, worldUV(geo), mats.wallpaper, { y: H / 2, z: -thick / 2, cast: solid });
  };
  for (const [a, b] of spans(length, gap)) piece(a, b, 0, H);
  if (opening) piece(gap![0], gap![1], opening.h, H);
  // A run of trim below the doorway's head stops at the doorway's frame; above it, it runs right across.
  const cut: [number, number] | null = gap ? [gap[0] - 0.13, gap[1] + 0.13] : null;
  const glass: [number, number] | null = window ? [window.x - window.w / 2, window.x + window.w / 2] : null;
  const run = (y: number, h: number, d: number, r: number, mat: typeof dark, z: number): void => {
    const across = glass && y + h / 2 > window!.y - window!.h / 2 && y - h / 2 < window!.y + window!.h / 2;
    for (const [a, b] of spans(length, cut && y - h / 2 < opening!.h ? cut : across ? glass : null)) add(g, rbox(b - a, h, d, r), mat, { x: (a + b) / 2, y, z, cast: false });
    // Under the window it goes on, up to the frame.
    const low = y - h / 2, sill = across ? window!.y - window!.h / 2 : low;
    if (sill - low > 0.02) add(g, rbox(glass![1] - glass![0], sill - low, d, r), mat, { x: (glass![0] + glass![1]) / 2, y: (low + sill) / 2, z, cast: false });
  };
  run(0.55, 0.82, 0.02, 0.004, dark, 0.01);
  run(0.08, 0.16, 0.04, 0.012, trim, 0.02);
  run(0.985, 0.06, 0.055, 0.014, trim, 0.0275);
  const panels = Math.round(length / 0.92), pw = length / panels;
  for (let i = 0; i < panels; i++) {
    const x = -length / 2 + pw * (i + 0.5);
    // A panel that would run into the doorway's frame is left out.
    if (cut && x + (pw - 0.18) / 2 > cut[0] && x - (pw - 0.18) / 2 < cut[1]) continue;
    add(g, rbox(pw - 0.18, 0.56, 0.018, 0.012), dark, { x, y: 0.56, z: 0.029, cast: false });
    add(g, rbox(pw - 0.3, 0.44, 0.012, 0.01), dark, { x, y: 0.56, z: 0.044, cast: false });
  }
  run(2.48, 0.035, 0.03, 0.01, trim, 0.015);
  add(g, rbox(length, 0.16, 0.07, 0.02), mats.plaster, { y: H - 0.08, z: 0.035, cast: false });
  add(g, rbox(length, 0.07, 0.15, 0.02), mats.plaster, { y: H - 0.035, z: 0.075, cast: false });
  return g;
}

/** Stands a prop in a room, with what it takes up and its seats. */
export function place(prop: Prop, x: number, z: number, yaw: number, room: Pick<Room, 'group' | 'boxes' | 'seats'>): void {
  prop.object.position.set(x, 0, z);
  prop.object.rotation.y = yaw;
  room.group.add(prop.object);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const b of prop.boxes) room.boxes.push(boxAt(x + b.x * c + b.z * s, z - b.x * s + b.z * c, b.w, b.d, b.h, yaw));
  for (const seat of prop.seats) {
    room.seats.push({ id: room.seats.length + 1, x: x + seat.x * c + seat.z * s, y: seat.y, z: z - seat.x * s + seat.z * c, yaw, tail: seat.tail, width: seat.width, front: seat.front, arm: seat.arm, open: seat.open, occupant: null,
      ...(seat.from && { stand: { x: x + (seat.x + seat.from[0]) * c + (seat.z + seat.from[1]) * s, z: z - (seat.x + seat.from[0]) * s + (seat.z + seat.from[1]) * c } }) });
  }
}

/**
 * The cinema on the first floor, built at floor level and raised to `UP` as a whole. Its lamps are
 * built round the house's lights, made before it. The stairs from the hall come up through its floor.
 */
export function buildRoom(mats: Materials, _quality: Quality, lights: HouseLights, paintings: PaintingImages, carpets: CarpetImages, street: Texture): Room {
  const group = new Group();
  group.position.y = UP;
  const { halfWidth: W, halfDepth: D, height: H } = ROOM;

  // The floorboards round the stairwell. They cast shadows: the lamps' light stays out of the hall below.
  for (const p of wallPieces({ x0: -W - 0.15, x1: W + 0.15, y0: -D - 0.15, y1: D + 0.15 }, [{ x0: WELL.x0, x1: WELL.x1 + 0.2, y0: WELL.z0, y1: WELL.z1 + 0.2 }])) {
    add(group, worldUV(new BoxGeometry(p.x1 - p.x0, 0.1, p.y1 - p.y0).translate((p.x0 + p.x1) / 2, -0.05, (p.y0 + p.y1) / 2), 2), mats.floor);
  }
  stairwell(mats, group);
  add(group, worldUV(new BoxGeometry(W * 2 + 0.3, 0.1, D * 2 + 0.3), 2), mats.plaster, { y: H + 0.05, cast: false });
  // Ceiling rose. The profile runs from its lowest point up to the rim so the faces point down into
  // the room, and it has no flat top: a top lying in the ceiling's own plane flickers against it.
  add(group, turned([[0, -0.13], [0.16, -0.12], [0.2, -0.08], [0.36, -0.07], [0.4, -0.04], [0.52, -0.02], [0.5, 0.01]], 48), mats.plaster, { y: H, cast: false });
  for (const [length, x, z, yaw] of [[W * 2, 0, -D, 0], [W * 2, 0, D, Math.PI], [D * 2, -W, 0, Math.PI / 2], [D * 2, W, 0, -Math.PI / 2]] as const) {
    // The window's wall: its frame and sill, 9 cm of wood round the glass, take the place of the rails.
    const w = wall(mats, length, undefined, H, x < 0 ? { x: -CINEMA_WINDOW.z, y: CINEMA_WINDOW.y - UP, w: CINEMA_WINDOW.w + 0.18, h: CINEMA_WINDOW.h + 0.18 } : undefined);
    w.position.set(x, 0, z);
    w.rotation.y = yaw;
    group.add(w);
  }
  // The Vase Carpet, across the room, all four sofas' front feet on it (props/carpets.ts).
  carpet(group, carpets, LAID.cinema.which, LAID.cinema.width, LAID.cinema);

  const fill = lights.fill;
  group.add(fill);

  const lamps = lights.lamps.map((pool) => lamp(mats, pool));
  const gram = gramophone(mats), set = tv(mats), proj = projector(mats), coffee = coffeeBar(mats), cart = popcornCart(mats);
  const room: Room = { group, boxes: [], seats: [], lamps, gramophone: gram, tv: set, projector: proj, coffee, fill, fittings: { bulbs: [], attachBulbs: () => {} }, show: () => {}, tick: cart.tick };

  const make: Record<string, () => Prop> = {
    futon: () => futon(mats), ottoman: () => ottoman(mats),
    bookshelf: () => bookshelf(mats),
    popcorn: () => sideTable(mats, 'popcorn'), champagne: () => sideTable(mats, 'champagne'), palm: () => palm(mats, { seed: 2, tall: 1.1, spread: { x0: PANELLING - W - LAYOUT.find((p) => p.prop === 'palm')!.x } }),
    lampA: () => lamps[0], lampB: () => lamps[1], gramophone: () => gram, tv: () => set,
  };
  for (const item of LAYOUT) place(make[item.prop](), item.x, item.z, item.yaw, room);
  place(coffee, COFFEE_BAR.x, COFFEE_BAR.z, Math.PI, room);
  place(cart, POPCORN.x, POPCORN.z, Math.PI, room);
  for (const f of FIXTURES) room.boxes.push(boxAt(f.x, f.z, f.w, f.d, f.h));
  for (const clash of overlaps(room.boxes)) console.warn(`Room layout: colliders ${clash[0]} and ${clash[1]} overlap`);

  const win = nightWindow(mats, street);
  win.position.set(-W, CINEMA_WINDOW.y - UP, CINEMA_WINDOW.z); win.rotation.y = Math.PI / 2;
  proj.object.position.set(0, 2.42, D); proj.object.rotation.y = Math.PI;
  group.add(win, proj.object);
  // The front windows either side of the projector, curtained for the film: one behind the gramophone, one over the stairs.
  for (const [x, foot] of [[-3.25, 0.02], [3.25, 0.78]]) {
    const c = new Group();
    c.position.set(x, 0, D); c.rotation.y = Math.PI;
    drawnCurtains(mats, c, 1.36, 2.62, foot);
    group.add(c);
  }

  // The paintings: three upright ones close together on the window wall, the two wide ones on
  // the opposite wall, the wave by the projector.
  const hang: [Painting, number, number, number, number][] = [['pearl', -W, 1.7, 1.55, Math.PI / 2], ['scream', -W, 1.95, 2.3, Math.PI / 2], ['kiss', -W, 1.65, 3.05, Math.PI / 2], ['starrynight', W, 1.75, 0.55, -Math.PI / 2], ['nightwatch', W, 1.9, 3.0, -Math.PI / 2], ['wave', 1.72, 1.85, D, Math.PI]];
  hang.forEach(([which, x, y, z, yaw], i) => {
    const p = painting(mats, paintings, which, i % 2 === 1);
    p.position.set(x, y, z); p.rotation.y = yaw;
    group.add(p);
  });
  // Sconces either side of the screen and either side of the projector, the chandelier from the
  // rose, a picture lamp over each painting. They dim with the floor lamps, as their baked light does.
  room.fittings = fittings(mats, group, {
    sconces: [[-3.1, -D, 0], [3.1, -D, 0], [-0.95, D, Math.PI], [0.95, D, Math.PI]],
    chandelier: [0, 0, H],
    paintings: hang.map(([which, x, y, z, yaw]) => ({ x, y, z, yaw, ...framed(which) })),
  }, dimmer);
  // A little over the counter: a lamp for the coffee, and the cart's own on the heap under its roof.
  const over = (at: [number, number, number], to: [number, number, number], angle: number, intensity: number): SpotLight => {
    const light = new SpotLight(AMBER, 0, 5, angle, 0.7, 2);
    light.position.set(...at); light.target.position.set(...to);
    room.fittings.bulbs.push({ light, intensity });
    return light;
  };
  const extra = [over([COFFEE_BAR.x, 2.75, COFFEE_BAR.z - 0.95], [COFFEE_BAR.x, 0.95, COFFEE_BAR.z - 0.2], 0.75, 5), over([POPCORN.x - 0.08, 1.5, POPCORN.z - 0.75], [POPCORN.x, 0.7, POPCORN.z - 0.4], 1.15, 0.6)];
  const { attachBulbs } = room.fittings;
  room.fittings.attachBulbs = () => { attachBulbs(); for (const l of extra) group.add(l, l.target); };
  mergeStatic(group);
  room.show = shower(group);
  return room;
}

/**
 * A banister: turned balusters under a moulded handrail, from (x0, y0, z0) to (x1, y1, z1) on the
 * floor of `g`; sloped when the two ends are at different heights, as up a flight of stairs.
 */
export function banister(mats: Materials, g: Group, x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = y0): void {
  const rail = mats.wood(PALETTE.mahogany, 0.6), baluster = mats.wood(PALETTE.walnut);
  const length = Math.hypot(x1 - x0, z1 - z0, y1 - y0), flat = Math.hypot(x1 - x0, z1 - z0);
  const top = 0.92;
  // The handrail's section, as a joiner planes it: a rounded back over two fingers' hollows.
  const section = new Shape([[-0.02, -0.032], [0.02, -0.032], [0.02, -0.018], [0.027, -0.01], [0.034, 0.002], [0.034, 0.014], [0.027, 0.026], [0.012, 0.033], [-0.012, 0.033], [-0.027, 0.026], [-0.034, 0.014], [-0.034, 0.002], [-0.027, -0.01], [-0.02, -0.018]].map(([x, y]) => new Vector2(x, y)));
  const handrail = add(g, worldUV(new ExtrudeGeometry(section, { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2)), rail, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + top, z: (z0 + z1) / 2 });
  // Turned to the run, then tipped up to the slope.
  handrail.rotation.set(-Math.atan2(y1 - y0, flat), Math.atan2(x1 - x0, z1 - z0), 0, 'YXZ');
  const n = Math.max(2, Math.round(flat / 0.13));
  const shape = turned([[0.021, 0], [0.021, 0.1], [0.012, 0.112], [0.019, 0.13], [0.012, 0.148], [0.0125, 0.17], [0.023, 0.25], [0.022, 0.29], [0.012, 0.42], [0.0095, 0.62], [0.0115, 0.7], [0.018, 0.715], [0.0115, 0.73], [0.017, 0.75], [0.017, top - 0.02]], 8);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    add(g, shape, baluster, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, cast: false });
  }
  // The newel posts: a square foot, a turned shaft, a square block where the rail comes in, a cap and a ball.
  const shaft = turned([[0.036, 0.3], [0.042, 0.31], [0.042, 0.325], [0.028, 0.34], [0.03, 0.37], [0.043, 0.46], [0.042, 0.52], [0.03, 0.66], [0.027, 0.74], [0.04, 0.755], [0.04, 0.77], [0.032, 0.79]], 16);
  const cap = turned([[0.062, 0], [0.066, 0.008], [0.062, 0.018], [0.034, 0.028], [0.022, 0.036], [0.026, 0.044], [0.046, 0.062], [0.053, 0.086], [0.047, 0.112], [0.026, 0.13], [0, 0.135]], 20);
  for (const [x, z, y] of [[x0, z0, y0], [x1, z1, y1]]) {
    add(g, rbox(0.095, 0.31, 0.095, 0.006), rail, { x, y: y + 0.155, z });
    add(g, shaft, rail, { x, y, z });
    add(g, rbox(0.09, 0.24, 0.09, 0.006), rail, { x, y: y + 0.9, z });
    add(g, cap, rail, { x, y: y + 1.015, z });
  }
}

/** The edge of the stairwell in the cinema's floor: lined down to the hall's ceiling, and railed round. */
function stairwell(mats: Materials, g: Group): void {
  const trim = mats.wood(PALETTE.mahogany);
  const deep = UP - ROOM.height + 0.1;
  // Lining boards on the two open sides, from just under the floor's own surface down to the hall's ceiling.
  add(g, rbox(WELL.x1 - WELL.x0, deep, 0.03, 0.006), trim, { x: (WELL.x0 + WELL.x1) / 2, y: -deep / 2 - 0.002, z: WELL.z0 });
  add(g, rbox(0.03, deep, WELL.z1 - WELL.z0, 0.006), trim, { x: WELL.x0, y: -deep / 2 - 0.002, z: (WELL.z0 + WELL.z1) / 2 });
  // The rail runs along the open side and down the near end, leaving the end where the stairs arrive open.
  banister(mats, g, WELL.x1 - 0.06, WELL.z0, WELL.x0, WELL.z0);
  banister(mats, g, WELL.x0, WELL.z0, WELL.x0, WELL.z0 + 0.8);
  // Where the well opens the cinema's two walls down to the hall, their paper is carried on down.
  add(g, rbox(WELL.x1 - WELL.x0, deep, 0.02, 0), mats.wallpaper, { x: (WELL.x0 + WELL.x1) / 2, y: -deep / 2, z: WELL.z1 - 0.01, cast: false });
  add(g, rbox(0.02, deep, WELL.z1 - WELL.z0, 0), mats.wallpaper, { x: WELL.x1 - 0.01, y: -deep / 2, z: (WELL.z0 + WELL.z1) / 2, cast: false });
}
