import { BoxGeometry, ExtrudeGeometry, Group, Shape, SpotLight, Vector2, type AmbientLight, type Texture } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, turned, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { atOnce } from '../core/slowly';
import { mergeSlowly } from '../render/merge';
import { shower } from '../render/shown';
import type { Quality } from '../render/quality';
import { boxAt, overlaps, PANELLING, type Bounds, type Box } from './colliders';
import { CINEMA_WINDOW, COFFEE_BAR, COUNTERS, FIXTURES, LAYOUT, POPCORN, UP, WALL, WELL } from './layout';
import { wallPieces } from './exterior';
import { PALETTE, type Prop } from './prop';
import { bookshelf } from './props/bookshelf';
import { bar, MINI_BAR } from './props/bar';
import { cocktailTable } from './props/cocktail-table';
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

export const ROOM: Bounds = { halfWidth: 4.5, halfDepth: 4, height: 3.1, floor: UP };

export interface Room {
  group: Group;
  boxes: Box[];
  seats: Seat[];
  lamps: LampProp[];
  gramophone: GramophoneProp;
  projector: ProjectorProp;
  coffee: CoffeeBar;
  fill: AmbientLight;
  fittings: Fittings;
  show(shown: boolean): void;
  tick(seconds: number): void;
}

export interface Opening { x: number; w: number; h: number }

function spans(length: number, gap: [number, number] | null): [number, number][] {
  if (!gap) return [[-length / 2, length / 2]];
  return [[-length / 2, gap[0]], [gap[1], length / 2]].filter(([a, b]) => b - a > 0.01) as [number, number][];
}

export function wall(mats: Materials, length: number, opening?: Opening, H = ROOM.height, window?: Opening & { y: number }, { thick = WALL, solid = !!opening } = {}): Group {
  const g = new Group();
  const dark = mats.wood(PALETTE.walnut), trim = mats.wood(PALETTE.mahogany);
  const gap: [number, number] | null = opening ? [opening.x - opening.w / 2, opening.x + opening.w / 2] : null;
  const piece = (x0: number, x1: number, y0: number, y1: number): void => {
    const geo = new BoxGeometry(x1 - x0, y1 - y0, thick).translate((x0 + x1) / 2, (y0 + y1) / 2 - H / 2, 0);
    add(g, worldUV(geo), mats.wallpaper, { y: H / 2, z: -thick / 2, cast: solid });
  };
  for (const [a, b] of spans(length, gap)) piece(a, b, 0, H);
  if (opening) piece(gap![0], gap![1], opening.h, H);
  const cut: [number, number] | null = gap ? [gap[0] - 0.13, gap[1] + 0.13] : null;
  const glass: [number, number] | null = window ? [window.x - window.w / 2, window.x + window.w / 2] : null;
  const run = (y: number, h: number, d: number, r: number, mat: typeof dark, z: number): void => {
    const across = glass && y + h / 2 > window!.y - window!.h / 2 && y - h / 2 < window!.y + window!.h / 2;
    for (const [a, b] of spans(length, cut && y - h / 2 < opening!.h ? cut : across ? glass : null)) add(g, rbox(b - a, h, d, r), mat, { x: (a + b) / 2, y, z, cast: false });
    const low = y - h / 2, sill = across ? window!.y - window!.h / 2 : low;
    if (sill - low > 0.02) add(g, rbox(glass![1] - glass![0], sill - low, d, r), mat, { x: (glass![0] + glass![1]) / 2, y: (low + sill) / 2, z, cast: false });
  };
  run(0.55, 0.82, 0.02, 0.004, dark, 0.01);
  run(0.08, 0.16, 0.04, 0.012, trim, 0.02);
  run(0.985, 0.06, 0.055, 0.014, trim, 0.0275);
  const panels = Math.round(length / 0.92), pw = length / panels;
  for (let i = 0; i < panels; i++) {
    const x = -length / 2 + pw * (i + 0.5);
    if (cut && x + (pw - 0.18) / 2 > cut[0] && x - (pw - 0.18) / 2 < cut[1]) continue;
    add(g, rbox(pw - 0.18, 0.56, 0.018, 0.012), dark, { x, y: 0.56, z: 0.029, cast: false });
    add(g, rbox(pw - 0.3, 0.44, 0.012, 0.01), dark, { x, y: 0.56, z: 0.044, cast: false });
  }
  run(2.48, 0.035, 0.03, 0.01, trim, 0.015);
  add(g, rbox(length, 0.16, 0.07, 0.02), mats.plaster, { y: H - 0.08, z: 0.035, cast: false });
  add(g, rbox(length, 0.07, 0.15, 0.02), mats.plaster, { y: H - 0.035, z: 0.075, cast: false });
  return g;
}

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

export const buildRoom = (...given: Parameters<typeof raiseRoom>): Room => atOnce(raiseRoom(...given));

export function* raiseRoom(mats: Materials, _quality: Quality, lights: HouseLights, paintings: PaintingImages, carpets: CarpetImages, street: Texture): Generator<void, Room> {
  const group = new Group();
  group.position.y = UP;
  const { halfWidth: W, halfDepth: D, height: H } = ROOM;

  for (const p of wallPieces({ x0: -W - 0.15, x1: W + 0.15, y0: -D - 0.15, y1: D + 0.15 }, [{ x0: WELL.x0, x1: WELL.x1 + 0.2, y0: WELL.z0, y1: WELL.z1 + 0.2 }])) {
    add(group, worldUV(new BoxGeometry(p.x1 - p.x0, 0.1, p.y1 - p.y0).translate((p.x0 + p.x1) / 2, -0.05, (p.y0 + p.y1) / 2), 2), mats.floor);
  }
  stairwell(mats, group);
  add(group, worldUV(new BoxGeometry(W * 2 + 0.3, 0.1, D * 2 + 0.3), 2), mats.plaster, { y: H + 0.05, cast: false });
  add(group, turned([[0, -0.13], [0.16, -0.12], [0.2, -0.08], [0.36, -0.07], [0.4, -0.04], [0.52, -0.02], [0.5, 0.01]], 48), mats.plaster, { y: H, cast: false });
  for (const [length, x, z, yaw] of [[W * 2, 0, -D, 0], [W * 2, 0, D, Math.PI], [D * 2, -W, 0, Math.PI / 2], [D * 2, W, 0, -Math.PI / 2]] as const) {
    const w = wall(mats, length, undefined, H, x < 0 ? { x: -CINEMA_WINDOW.z, y: CINEMA_WINDOW.y - UP, w: CINEMA_WINDOW.w + 0.18, h: CINEMA_WINDOW.h + 0.18 } : undefined);
    w.position.set(x, 0, z);
    w.rotation.y = yaw;
    group.add(w);
  yield;
  }
  carpet(group, carpets, LAID.cinema.which, LAID.cinema.width, LAID.cinema);

  const fill = lights.fill;
  group.add(fill);

  const lamps = lights.lamps.map((pool) => lamp(mats, pool));
  yield;
  const gram = gramophone(mats), proj = projector(mats);
  yield;
  const coffee = coffeeBar(mats);
  yield;
  const cart = popcornCart(mats);
  yield;
  yield;
  const room: Room = { group, boxes: [], seats: [], lamps, gramophone: gram, projector: proj, coffee, fill, fittings: { bulbs: [], attachBulbs: () => {} }, show: () => {}, tick: cart.tick };

  const make: Record<string, () => Prop> = {
    futon: () => futon(mats), cocktail: () => cocktailTable(mats),
    bookshelf: () => bookshelf(mats),
    popcorn: () => sideTable(mats, 'popcorn'), champagne: () => sideTable(mats, 'champagne'), palm: () => palm(mats, { seed: 2, tall: 1.1, spread: { x0: PANELLING - W - LAYOUT.find((p) => p.prop === 'palm')!.x } }),
    cornerPalm: () => { const at = LAYOUT.find((p) => p.prop === 'cornerPalm')!; return palm(mats, { seed: 5, tall: 1.3, spread: { x1: W - PANELLING - at.x, z0: PANELLING - D - at.z } }); },
    lampA: () => lamps[0], lampB: () => lamps[1], gramophone: () => gram, minibar: () => bar(mats, MINI_BAR),
  };
  for (const item of LAYOUT) { place(make[item.prop](), item.x, item.z, item.yaw, room); yield; }
  yield;
  place(coffee, COFFEE_BAR.x, COFFEE_BAR.z, Math.PI, room);
  yield;
  place(cart, POPCORN.x, POPCORN.z, Math.PI, room);
  yield;
  for (const f of FIXTURES) room.boxes.push(boxAt(f.x, f.z, f.w, f.d, f.h));
  for (const clash of overlaps(room.boxes)) console.warn(`Room layout: colliders ${clash[0]} and ${clash[1]} overlap`);

  const win = nightWindow(mats, street);
  win.position.set(-W, CINEMA_WINDOW.y - UP, CINEMA_WINDOW.z); win.rotation.y = Math.PI / 2;
  proj.object.position.set(0, 2.42, D); proj.object.rotation.y = Math.PI;
  group.add(win, proj.object);
  for (const [x, foot] of [[-3.25, 0.02], [3.25, 0.78]]) {
    const c = new Group();
    c.position.set(x, 0, D); c.rotation.y = Math.PI;
    drawnCurtains(mats, c, 1.36, 2.62, foot);
    group.add(c);
  }

  const hang: [Painting, number, number, number, number][] = [['pearl', -W, 1.75, 2.66, Math.PI / 2], ['venus', -W, 2.1, COUNTERS.above.z, Math.PI / 2], ['kiss', -W, 1.75, 3.4, Math.PI / 2], ['starrynight', W, 1.75, 0.55, -Math.PI / 2], ['nightwatch', W, 1.9, 3.0, -Math.PI / 2], ['scream', 1.72, 1.85, D, Math.PI]];
  hang.forEach(([which, x, y, z, yaw], i) => {
    const p = painting(mats, paintings, which, i % 2 === 1);
    p.position.set(x, y, z); p.rotation.y = yaw;
    group.add(p);
  });
  room.fittings = fittings(mats, group, {
    sconces: [[-3.1, -D, 0], [3.1, -D, 0], [-0.95, D, Math.PI], [0.95, D, Math.PI]],
    chandelier: [0, 0, H],
    paintings: hang.map(([which, x, y, z, yaw]) => ({ x, y, z, yaw, ...framed(which) })),
  }, dimmer);
  const over = (at: [number, number, number], to: [number, number, number], angle: number, intensity: number): SpotLight => {
    const light = new SpotLight(AMBER, 0, 5, angle, 0.7, 2);
    light.position.set(...at); light.target.position.set(...to);
    room.fittings.bulbs.push({ light, intensity });
    return light;
  };
  const extra = [over([COFFEE_BAR.x, 2.75, COFFEE_BAR.z - 0.95], [COFFEE_BAR.x, 0.95, COFFEE_BAR.z - 0.2], 0.75, 5), over([POPCORN.x - 0.08, 1.5, POPCORN.z - 0.75], [POPCORN.x, 0.7, POPCORN.z - 0.4], 1.15, 0.6), over([COUNTERS.above.x + 1, 2.8, COUNTERS.above.z], [COUNTERS.above.x + 0.2, 1.05, COUNTERS.above.z], 0.7, 9)];
  const { attachBulbs } = room.fittings;
  room.fittings.attachBulbs = () => { attachBulbs(); for (const l of extra) group.add(l, l.target); };
  yield* mergeSlowly(group);
  room.show = shower(group);
  return room;
}

export function banister(mats: Materials, g: Group, x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = y0): void {
  const rail = mats.wood(PALETTE.mahogany, 0.6), baluster = mats.wood(PALETTE.walnut);
  const length = Math.hypot(x1 - x0, z1 - z0, y1 - y0), flat = Math.hypot(x1 - x0, z1 - z0);
  const top = 0.92;
  const section = new Shape([[-0.02, -0.032], [0.02, -0.032], [0.02, -0.018], [0.027, -0.01], [0.034, 0.002], [0.034, 0.014], [0.027, 0.026], [0.012, 0.033], [-0.012, 0.033], [-0.027, 0.026], [-0.034, 0.014], [-0.034, 0.002], [-0.027, -0.01], [-0.02, -0.018]].map(([x, y]) => new Vector2(x, y)));
  const handrail = add(g, worldUV(new ExtrudeGeometry(section, { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2)), rail, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + top, z: (z0 + z1) / 2 });
  handrail.rotation.set(-Math.atan2(y1 - y0, flat), Math.atan2(x1 - x0, z1 - z0), 0, 'YXZ');
  const n = Math.max(2, Math.round(flat / 0.13));
  const shape = turned([[0.021, 0], [0.021, 0.1], [0.012, 0.112], [0.019, 0.13], [0.012, 0.148], [0.0125, 0.17], [0.023, 0.25], [0.022, 0.29], [0.012, 0.42], [0.0095, 0.62], [0.0115, 0.7], [0.018, 0.715], [0.0115, 0.73], [0.017, 0.75], [0.017, top - 0.02]], 8);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    add(g, shape, baluster, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, cast: false });
  }
  const shaft = turned([[0.036, 0.3], [0.042, 0.31], [0.042, 0.325], [0.028, 0.34], [0.03, 0.37], [0.043, 0.46], [0.042, 0.52], [0.03, 0.66], [0.027, 0.74], [0.04, 0.755], [0.04, 0.77], [0.032, 0.79]], 16);
  const cap = turned([[0.062, 0], [0.066, 0.008], [0.062, 0.018], [0.034, 0.028], [0.022, 0.036], [0.026, 0.044], [0.046, 0.062], [0.053, 0.086], [0.047, 0.112], [0.026, 0.13], [0, 0.135]], 20);
  for (const [x, z, y] of [[x0, z0, y0], [x1, z1, y1]]) {
    add(g, rbox(0.095, 0.31, 0.095, 0.006), rail, { x, y: y + 0.155, z });
    add(g, shaft, rail, { x, y, z });
    add(g, rbox(0.09, 0.24, 0.09, 0.006), rail, { x, y: y + 0.9, z });
    add(g, cap, rail, { x, y: y + 1.015, z });
  }
}

function stairwell(mats: Materials, g: Group): void {
  const trim = mats.wood(PALETTE.mahogany);
  const deep = UP - ROOM.height + 0.1;
  add(g, rbox(WELL.x1 - WELL.x0, deep, 0.03, 0.006), trim, { x: (WELL.x0 + WELL.x1) / 2, y: -deep / 2 - 0.002, z: WELL.z0 });
  add(g, rbox(0.03, deep, WELL.z1 - WELL.z0, 0.006), trim, { x: WELL.x0, y: -deep / 2 - 0.002, z: (WELL.z0 + WELL.z1) / 2 });
  banister(mats, g, WELL.x1 - 0.06, WELL.z0, WELL.x0, WELL.z0);
  banister(mats, g, WELL.x0, WELL.z0, WELL.x0, WELL.z0 + 0.8);
  add(g, rbox(WELL.x1 - WELL.x0, deep, 0.02, 0), mats.wallpaper, { x: (WELL.x0 + WELL.x1) / 2, y: -deep / 2, z: WELL.z1 - 0.01, cast: false });
  add(g, rbox(0.02, deep, WELL.z1 - WELL.z0, 0), mats.wallpaper, { x: WELL.x1 - 0.01, y: -deep / 2, z: (WELL.z0 + WELL.z1) / 2, cast: false });
}
