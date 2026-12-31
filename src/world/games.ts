import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SpotLight, SRGBColorSpace, type Object3D, type Texture, type Vector3 } from 'three';
import type { Seat } from '../player/seats';
import { add, rbox, turned, worldUV } from '../render/geometry';
import { letGo } from '../render/once';
import type { Materials } from '../render/materials/library';
import type { Box } from './colliders';
import { GAMES, GROUND_FLOOR, HALL } from './layout';
import { PALETTE, type Prop } from './prop';
import { bandit, banditSeat, MACHINE } from './props/bandit';
import { aquarium, type Aquarium } from './props/aquarium';
import { bentwood, stool } from './props/bar';
import { carpet, LAID, type CarpetImages } from './props/carpets';
import { cashier } from './props/cashier';
import { CHESS, CHESS_RULES, chessChair, chessTable } from './props/chess-table';
import { palm } from './props/comforts';
import { DARTS, dartboard, slate, type Slate } from './props/dartboard';
import type { Bulb, FittingPlaces } from './props/fittings';
import { futon } from './props/futon';
import { ANGLES, chairAt, inRoom, JACK, jackTable, RULES } from './props/jack-table';
import { AMBER } from './props/lamp';
import { booklet } from './props/signs';
import { lastSpins, rotor, SPINS, WHEEL, wheelTable } from './props/wheel-table';
import { place, wall } from './room';

export interface GamesRoom {
  tank: Aquarium;
  sconces: FittingPlaces['sconces'];
  bulbs: { bulb: Bulb; parent: Object3D }[];
  slate: Slate;
  spins: ReturnType<typeof lastSpins>;
  rotor: Group;
  tick(seconds: number, eye?: Vector3, guest?: { x: number; z: number }): void;
}

export const STOOLS = [-0.95, -0.32, 0.31].map((x) => ({ x: WHEEL.x + x, z: WHEEL.z - 0.84 }));
export const WHEEL_BOOK = { x: WHEEL.x - 1.1, y: WHEEL.top, z: WHEEL.z + 0.36 };
export const DARTS_BOOK = { x: DARTS.slate, y: 1, z: GAMES.z1 };
export const BOOKLET = { ...inRoom(RULES), y: JACK.top };
export const BANDITS = [-1.16, 1.16].map((aside) => GAMES.door.x + aside).map((x) => ({ x, z: GAMES.z1, yaw: Math.PI, seat: { x, z: GAMES.z1 - MACHINE.seat.z }, book: { x: x + 0.288, y: MACHINE.base, z: GAMES.z1 - 0.33 } }));
export type BanditPlace = (typeof BANDITS)[number];
export const CASHIER = { x: GAMES.x0, z: -5.5 }, TANK = { x: GAMES.x0, z: -10.05 }, SOFA = { x: GAMES.x0 + 0.52, z: -7.36 };

export const SHADE = { r: 0.225, low: 1.95, apart: 0.75 };
export const LAMPS = [
  { over: 'blackjack', ...inRoom({ x: 0, z: -0.44 }), yaw: JACK.yaw, shades: [-1, 0, 1] },
  { over: 'roulette', x: WHEEL.x, z: WHEEL.z, yaw: 0, shades: [-1, 0, 1] },
  { over: 'chess', x: CHESS.x, z: CHESS.z, yaw: 0, shades: [0] },
].map((l) => ({ ...l, shades: l.shades.map((s) => s * SHADE.apart).map((along) => ({ along, x: l.x + along * Math.cos(l.yaw), z: l.z - along * Math.sin(l.yaw) })) }));

const BESIDE = { x: 0.3, z: -0.65 };

function greened(mats: Materials): Materials {
  const paper = (mats.wallpaper as MeshStandardMaterial).map as Texture | null;
  if (!paper?.image) return mats;
  const image = paper.image as ImageBitmap, c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  const g = c.getContext('2d')!;
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height), p = data.data;
  for (let i = 0; i < p.length; i += 4) { const r = p[i], q = p[i + 1]; p[i] = r * 0.2 + q * 0.4; p[i + 1] = r * 0.52 + q * 0.4; p[i + 2] = r * 0.34 + q * 0.4; }
  g.putImageData(data, 0, 0);
  const map = new CanvasTexture(c);
  letGo(map);
  map.flipY = paper.flipY; map.colorSpace = SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = RepeatWrapping; map.repeat.copy(paper.repeat);
  return Object.create(mats, { wallpaper: { value: new MeshStandardMaterial({ map, color: 0xb9a596, roughness: 0.88 }) } }) as Materials;
}

export function* raiseGames(mats: Materials, group: Group, boxes: Box[], seats: Seat[], carpets: CarpetImages): Generator<void, GamesRoom> {
  const { x0, x1, z0, z1, door } = GAMES, H = HALL.height, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, parlour = GROUND_FLOOR.z0;
  add(group, worldUV(new BoxGeometry(W + 0.3, 0.1, parlour - 0.15 - z0 + 0.15).translate(cx, -0.05, (parlour - 0.15 + z0 - 0.15) / 2), 2), mats.floor, { cast: false });
  add(group, worldUV(new BoxGeometry(W + 0.3, 0.1, D + 0.3).translate(cx, H + 0.05, cz), 2), mats.plaster, { cast: false });
  const green = greened(mats);
  yield;
  for (const [length, x, z, yaw, opening] of [[W, cx, z0, 0, undefined], [W, cx, z1, Math.PI, { x: cx - door.x, w: door.w, h: door.h }], [D, x0, cz, Math.PI / 2, undefined], [D, x1, cz, -Math.PI / 2, undefined]] as const) {
    const w = wall(green, length, opening, H, undefined, { solid: true });
    w.position.set(x, 0, z); w.rotation.y = yaw;
    group.add(w);
  yield;
  }
  const trim = mats.wood(PALETTE.mahogany, 0.8), deep = parlour - z1 + 0.06, mid = (parlour + z1) / 2;
  for (const s of [-1, 1]) add(group, rbox(0.03, door.h, deep, 0.004), trim, { x: door.x + s * (door.w / 2 - 0.013), y: door.h / 2, z: mid });
  add(group, rbox(door.w, 0.03, deep, 0.004), trim, { x: door.x, y: door.h - 0.013, z: mid });
  for (const [z, out] of [[parlour, 1], [z1, -1]]) {
    for (const s of [-1, 1]) add(group, rbox(0.1, door.h + 0.02, 0.05, 0.012), trim, { x: door.x + s * (door.w / 2 + 0.04), y: door.h / 2, z: z + out * 0.02 });
    add(group, rbox(door.w + 0.26, 0.12, 0.05, 0.01), trim, { x: door.x, y: door.h + 0.06, z: z + out * 0.02 });
  }

  const into = { group, boxes, seats };
  place(jackTable(mats), JACK.x, JACK.z, JACK.yaw, into);
  yield;
  const comeRound = (prop: Prop, from: [number, number]): Prop => ({ ...prop, seats: prop.seats.map((s) => ({ ...s, from })) });
  ANGLES.forEach((_, i) => { const c = chairAt(i), side = i < 2 ? 1 : -1; place(comeRound(bentwood(mats, side), [side * BESIDE.x, BESIDE.z]), c.x, c.z, c.yaw, into); });
  const how = booklet(mats, 'Blackjack');
  how.position.set(BOOKLET.x, JACK.top, BOOKLET.z); how.rotation.y = JACK.yaw + Math.PI - 0.3; group.add(how);
  const other = booklet(mats, 'Roulette');
  other.position.set(WHEEL_BOOK.x, WHEEL_BOOK.y, WHEEL_BOOK.z); other.rotation.y = 0.25; other.userData.dynamic = true; group.add(other);
  place(wheelTable(mats), WHEEL.x, WHEEL.z, 0, into);
  yield;
  for (const s of STOOLS) place(comeRound(stool(mats, 0.56), [0, -0.6]), s.x, s.z, 0, into);
  yield;
  const wheel = rotor(mats);
  wheel.position.set(WHEEL.x + WHEEL.bowl.x, WHEEL.top, WHEEL.z); wheel.rotation.y = 0.3; group.add(wheel);

  place(chessTable(mats), CHESS.x, CHESS.z, CHESS.yaw, into);
  yield;
  for (const i of [0, 1]) { const c = chessChair(i); place(comeRound(bentwood(mats, 1), [0.72, -0.1]), c.x, c.z, c.yaw, into); }
  const fifth = booklet(mats, 'Chess');
  fifth.position.set(CHESS_RULES.x, CHESS.top, CHESS_RULES.z); fifth.rotation.y = CHESS.yaw + Math.PI / 2; fifth.userData.dynamic = true; group.add(fifth);

  const hung = (object: Object3D, x: number, y: number): void => { object.position.set(x, y, z1); object.rotation.y = Math.PI; group.add(object); };
  const board = slate(mats), spins = lastSpins(mats);
  const third = booklet(mats, 'Darts');
  third.position.set(DARTS_BOOK.x, DARTS_BOOK.y, z1 - 0.04); third.rotation.set(Math.PI / 2, Math.PI, 0, 'YXZ'); third.userData.dynamic = true; group.add(third);
  hung(dartboard(mats), DARTS.x, DARTS.y); hung(board.object, DARTS.slate, 1.68); spins.object.position.set(WHEEL.x + SPINS.x, WHEEL.top, WHEEL.z + SPINS.z); spins.object.rotation.y = Math.PI; group.add(spins.object);
  add(group, new BoxGeometry(0.9, 0.006, 0.045), mats.brass, { x: DARTS.x, y: 0.003, z: z1 - DARTS.throw, cast: false });
  add(group, new BoxGeometry(0.72, 0.005, 2.3), mats.felt(0x2a2320), { x: DARTS.x, y: 0.002, z: z1 - 1.17, cast: false });

  for (const [i, { x, z, yaw, seat, book }] of BANDITS.entries()) {
    place(bandit(mats, i), x, z, yaw, into); place(banditSeat(mats), seat.x, seat.z, 0, into);
    const rules = booklet(mats, 'Slots');
    rules.position.set(book.x, book.y, book.z); rules.rotation.y = Math.PI - 0.08; rules.userData.dynamic = true; group.add(rules);
    yield;
  }
  place(cashier(mats), CASHIER.x, CASHIER.z, Math.PI / 2, into);
  yield;
  place(futon(mats), SOFA.x, SOFA.z, Math.PI / 2, into);
  yield;
  const tank = aquarium(mats);
  yield;
  place(tank, TANK.x, TANK.z, Math.PI / 2, into);
  yield;
  place(palm(mats, { seed: 4, tall: 1.1, spread: { x1: 0.3, z0: -0.3 } }), 4.05, -10.55, 0, into);
  yield;
  place(palm(mats, { seed: 9, tall: 0.95, spread: { z1: 0.3 } }), -1.55, -4.86, 0, into);
  yield;
  for (const at of [LAID.blackjack, LAID.gamesDoor]) carpet(group, carpets, at.which, at.width, at);

  const enamel = new MeshPhysicalMaterial({ color: 0x0e4a2c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 });
  const LOW = SHADE.low;
  for (const { x, z, yaw, shades } of LAMPS) {
    const l = new Group(), reach = shades.length > 1 ? SHADE.apart : 0.06;
    l.position.set(x, 0, z); l.rotation.y = yaw; group.add(l);
    for (const s of [-1, 1]) add(l, new CylinderGeometry(0.005, 0.005, H - LOW - 0.14, 6), mats.brass, { x: s * reach * 0.6, y: (H + LOW + 0.14) / 2, cast: false });
    for (const { along } of shades) {
      const at = { x: along, cast: false };
      add(l, turned([[0.22, LOW], [SHADE.r, LOW + 0.006], [0.21, LOW + 0.05], [0.15, LOW + 0.11], [0.06, LOW + 0.145], [0.03, LOW + 0.15]], 32), enamel, at);
      add(l, turned([[0.03, LOW + 0.145], [0.06, LOW + 0.14], [0.148, LOW + 0.105], [0.206, LOW + 0.048], [0.22, LOW]], 32), mats.glow(0xffdca0, 0.9), { ...at, receive: false });
      add(l, turned([[0, LOW + 0.035], [0.022, LOW + 0.045], [0.028, LOW + 0.07], [0, LOW + 0.12]], 14), mats.glow(0xffe2b0, 2), { ...at, receive: false });
    }
    add(l, new CylinderGeometry(0.014, 0.014, reach * 2 + 0.2, 10).rotateZ(Math.PI / 2), mats.brass, { y: LOW + 0.16, cast: false });
  }

  const spot = (at: [number, number, number], to: [number, number, number], angle: number, reach: number, colour: number, intensity: number): GamesRoom['bulbs'][number] => {
    const light = new SpotLight(colour, 0, reach, angle, 0.75, 2);
    light.position.set(...at); light.target.position.set(...to);
    return { bulb: { light, intensity }, parent: group };
  };
  return {
    slate: board, spins, rotor: wheel, tank, tick: tank.swim,
    sconces: [[-3.6, z0, 0], [-0.75, z0, 0], [door.x + 1.49, z0, 0], [-2.1, z1, Math.PI], [x1, -6.4, -Math.PI / 2], [x0, -8.72, Math.PI / 2]],
    bulbs: [
      ...LAMPS.flatMap(({ shades }) => shades.map(({ x, z }) => spot([x, LOW + 0.07, z], [x, 0, z], 1.12, 5, AMBER, 4.5))),
      spot([DARTS.x, 2.75, z1 - 0.9], [DARTS.x, 1.7, z1], 0.6, 5, AMBER, 9), spot([DARTS.slate - 0.15, 2.85, z1 - 1.1], [DARTS.slate - 0.25, 1.6, z1], 0.7, 5, AMBER, 7),
      spot([x0 + 0.9, 2.8, CASHIER.z], [x0 + 0.3, 0.9, CASHIER.z], 0.9, 5, AMBER, 6), spot([x0 + 0.5, 1.98, CASHIER.z], [x0 + 0.26, 1.1, CASHIER.z], 1.2, 2.2, AMBER, 1.6),
      spot([x0 + 0.35, 1.25, TANK.z], [x0 + 1.6, 0.6, TANK.z], 1.3, 4, 0xd8d6a0, 2),
      ...BANDITS.map(({ x }) => spot([x, 2.8, z1 - 0.95], [x, 1.15, z1 - 0.3], 0.6, 5, AMBER, 7)),
      spot([door.x, 2.95, -6.2], [door.x, 0, -6.2], 1.15, 6, AMBER, 9),
    ],
  };
}
