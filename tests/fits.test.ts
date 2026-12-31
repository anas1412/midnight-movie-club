import { AmbientLight, Group, Mesh, MeshBasicMaterial, PointLight, SpotLight, Texture } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../src/characters/cast';
import { radiusOf } from '../src/characters/gesture';
import { Rig } from '../src/characters/rig';
import { standPoint, type Seat } from '../src/player/seats';
import type { Materials } from '../src/render/materials/library';
import { quality } from '../src/render/quality';
import { overlaps, pushOut, type Bounds, type Box } from '../src/world/colliders';
import { buildHall, GROUND_BOUNDS, propAt, PROPS, type PropName } from '../src/world/hall';
import { ARCH, CLOCK, COFFEE_BAR, COUNTERS, GAMES, GROUND_FLOOR, HALL, MIRROR, PARTITION, POPCORN, SPAWN, STAIRS, UP } from '../src/world/layout';
import { COUNTER, FORM, KEEPER, NOOK_END, SHOP, shopInSight } from '../src/world/shop';
import { HOUSEBOARD } from '../src/world/props/houseboard';
import { BEFORE_DESK } from '../src/play/desk';
import { ASIDE, BEFORE, LINE } from '../src/play/darts';
import { BANDITS, BOOKLET, STOOLS, TANK } from '../src/world/games';
import { BOOKTABLE, HEARTH, SHELVES, WING } from '../src/world/parlour';
import { chairAt } from '../src/world/props/jack-table';
import { DARTS } from '../src/world/props/dartboard';
import { BAR, staffedBar } from '../src/world/props/bar';
import { MACHINE } from '../src/world/props/bandit';
import { MACHINES } from '../src/play/reels';
import { buildRoom, ROOM } from '../src/world/room';

const plain = new MeshBasicMaterial();
const mats = new Proxy({}, { get: (_, k) => (k === 'maps' ? () => ({}) : ['wood', 'velvet', 'leather', 'felt', 'glow'].includes(String(k)) ? () => plain : plain) }) as unknown as Materials;
const anyPicture = new Proxy({}, { get: () => new Texture() }) as never;
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === 'data' ? new Uint8ClampedArray(4 << 20) : k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });

interface Floor { boxes: Box[]; bounds: Bounds; seats: Seat[]; from: { x: number; z: number } }
let below: Floor, above: Floor;
const street = new Group();
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
  const hall = buildHall(mats, quality, new PointLight(), anyPicture, anyPicture, new Texture());
  below = { boxes: hall.boxes, bounds: GROUND_BOUNDS, seats: hall.seats, from: { x: 0, z: 2.5 } };
  const fill = new AmbientLight(), lamps = [new SpotLight(), new SpotLight()];
  street.add(fill, ...lamps);
  const lights = { fill, lamps, hall: new PointLight(), porch: new SpotLight(), moon: new SpotLight() } as never;
  const room = buildRoom(mats, quality, lights, anyPicture, anyPicture, new Texture());
  above = { boxes: room.boxes, bounds: ROOM, seats: room.seats, from: SPAWN };
});
afterAll(() => vi.unstubAllGlobals());

it('leaves every lamp where it hangs while the cinema is built, or each surface on the street would be prepared again', () => {
  expect(street.children).toHaveLength(3);
});

const STEP = 0.04;
function ground(f: Floor, r: number): { x: number; z: number }[] {
  const free = (i: number, j: number): boolean => {
    const p = { x: i * STEP, z: j * STEP };
    pushOut(p, r, f.boxes, f.bounds);
    return Math.hypot(p.x - i * STEP, p.z - j * STEP) < 1e-6;
  };
  const start: [number, number] = [Math.round(f.from.x / STEP), Math.round(f.from.z / STEP)], seen = new Set([start.join()]), todo = [start], out: { x: number; z: number }[] = [];
  for (let at = todo.pop(); at; at = todo.pop()) {
    out.push({ x: at[0] * STEP, z: at[1] * STEP });
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n: [number, number] = [at[0] + a, at[1] + b];
      if (!seen.has(n.join()) && free(...n)) { seen.add(n.join()); todo.push(n); }
    }
  }
  return out;
}
const guests = CAST.map((make) => { const g = make(); return [g.name, radiusOf(new Rig(g.bones))] as const; });

describe.each(guests)('the %s', (_name, r) => {
  const near = (walked: { x: number; z: number }[], x: number, z: number): number => Math.min(...walked.map((p) => Math.hypot(p.x - x, p.z - z)));
  it('can get to everything on the ground floor', () => {
    const walked = ground(below, r);
    const { book, phone, board } = PROPS;
    for (const [what, x, z, reach] of [
      ['the guest book', book.stand.x, book.stand.z, 0.1], ['the telephone', phone.stand.x, phone.stand.z, 0.1], ['the board of public rooms', board.stand.x, board.stand.z, 0.1], ['the mirror', MIRROR.stand.x, MIRROR.stand.z, 0.1],
      ['the stairs', STAIRS.foot.x, STAIRS.foot.z, 0.1], ['the counter of the shop', SHOP.stand.x, SHOP.stand.z, 0.1], ['the clock', CLOCK.x, CLOCK.z, 0.8], ['the bar', ARCH.x, COUNTERS.below.z, 1.1],
      ['the fire', HEARTH.x + 1.05, HEARTH.z, 0.1], ['the books by the fire', BOOKTABLE.x, BOOKTABLE.z, 0.8], ['the bookcase', SHELVES.x, SHELVES.z, 0.8],
      ['the rules of blackjack', BOOKLET.x, BOOKLET.z, 0.8], ['the cashier', BEFORE_DESK.x, BEFORE_DESK.z, 0.1], ...BANDITS.map(({ book }, i) => [`the rules of slot machine ${i + 1}`, book.x, book.z, 0.52] as const), ['the fish', TANK.x + 0.9, TANK.z, 0.1], ['the throwing line', DARTS.x, GAMES.z1 - DARTS.throw, 0.1],
    ] as const) expect(near(walked, x, z), what).toBeLessThan(reach);
    for (const s of below.seats) { const p = standPoint(s); expect(near(walked, p.x, p.z), `the seat at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`).toBeLessThan(0.06); }
  });
  it('can use the board, the telephone and the guest book from where it stands to read them right up to the wall, but not through it', () => {
    const walked = ground(below, r);
    for (const name of Object.keys(PROPS) as PropName[]) {
      const { stand } = PROPS[name], before = walked.filter((p) => Math.abs(p.x - stand.x) < 0.3 && p.z >= HALL.z0 && p.z <= stand.z + 0.3);
      expect(before.length, name).toBeGreaterThan(20); expect(before.filter((p) => propAt(p.x, p.z) !== name), name).toEqual([]);
    }
    const behind = walked.filter((p) => p.z < HALL.z0); expect(behind.length).toBeGreaterThan(20); expect(behind.filter((p) => propAt(p.x, p.z))).toEqual([]);
    expect(propAt(PROPS.board.stand.x, PROPS.board.stand.z + 0.8)).toBeNull();
  });
  it('can get to everything in the cinema', () => {
    const walked = ground(above, r);
    expect(near(walked, COFFEE_BAR.x, COFFEE_BAR.z - 0.4)).toBeLessThan(0.9);
    expect(near(walked, POPCORN.x, POPCORN.z - 0.5)).toBeLessThan(0.9);
    for (const k of [-1, 0, 1]) expect(near(walked, COUNTERS.above.x + 0.4, COUNTERS.above.z + k * COUNTERS.above.half), 'the mini bar').toBeLessThan(COUNTERS.above.reach - 0.3);
    for (const s of above.seats) { const p = standPoint(s); expect(near(walked, p.x, p.z), `the seat at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`).toBeLessThan(0.06); }
  });
});

it('turns the wing chair to the arch, so nobody comes in behind it', () => {
  const dx = ARCH.x - WING.x, dz = HALL.z0 - WING.z;
  expect((dx * Math.sin(WING.yaw) + dz * Math.cos(WING.yaw)) / Math.hypot(dx, dz)).toBeGreaterThan(0.3);
});

it('has the door in sight of every chair and stool of the games room', () => {
  for (const at of [0, 1, 2, 3].map(chairAt).concat([...STOOLS, ...BANDITS.map((b) => b.seat)].map((s) => ({ ...s, yaw: 0 })))) {
    const s = below.seats.reduce((a, b) => (Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a)), dx = GAMES.door.x - s.x, dz = GAMES.z1 - s.z;
    expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeLessThan(0.05); expect((dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / Math.hypot(dx, dz)).toBeGreaterThan(0.4);
  }
});

it('keeps the way in to the games room open from the door to the far wall, with nobody sitting in it', () => {
  const { door, z0, z1 } = GAMES, left = door.x - door.w / 2, right = door.x + door.w / 2;
  expect(below.boxes.filter((b) => !b.wall && b.minZ < z1 && b.maxZ > z0 && b.maxX > left && b.minX < right)).toEqual([]);
  expect(below.seats.filter((s) => s.z < z1 && s.x > left - 0.2 && s.x < right + 0.2)).toEqual([]);
});

it('stands the one who throws just behind the brass line, the one who waits aside and further back, and the one who fetches the darts within reach of the board', () => {
  const brass = GAMES.z1 - DARTS.throw; expect(LINE.x).toBe(DARTS.x); expect(brass - LINE.z).toBeGreaterThan(0); expect(brass - LINE.z).toBeLessThan(0.2);
  expect(LINE.x - ASIDE.x).toBeGreaterThan(1); expect(LINE.z - ASIDE.z).toBeGreaterThan(0.5); expect(ASIDE.x).toBeGreaterThan(GAMES.door.x + GAMES.door.w / 2 + 0.4);
  expect(Math.abs(BEFORE.x - DARTS.x)).toBeLessThan(0.2); expect(BEFORE.x).toBeGreaterThan(DARTS.x); expect(GAMES.z1 - BEFORE.z).toBeGreaterThan(0.5); expect(GAMES.z1 - BEFORE.z).toBeLessThan(0.9);
  for (const [, r] of guests) { const walked = ground(below, r); for (const at of [LINE, ASIDE, BEFORE]) expect(Math.min(...walked.map((p) => Math.hypot(p.x - at.x, p.z - at.z)))).toBeLessThan(0.06); }
});

it('stands the two slot machines as far from the games room door as each other', () => {
  const [a, b] = BANDITS; expect(GAMES.door.x - a.x).toBeCloseTo(b.x - GAMES.door.x);
});

it('stands a slot machine on each side of the games room door, clear of the doorway, the slate and the throwing lane', () => {
  expect(BANDITS).toHaveLength(MACHINES); const [left, right] = BANDITS, half = MACHINE.wide / 2, trim = GAMES.door.w / 2 + 0.09;
  expect(GAMES.door.x - trim - (left.x + half)).toBeGreaterThan(0); expect(right.x - half - (GAMES.door.x + trim)).toBeGreaterThan(0); expect(DARTS.slate - 0.42 - (right.x + MACHINE.w / 2)).toBeGreaterThan(0.1); expect(DARTS.x - 0.36 - (right.x + half)).toBeGreaterThan(1);
});

it('stands the hall palm in the corner of the stairs beside the clock, as the feng shui has it, and leaves the floor free', () => {
  const pot = below.boxes.filter((b) => !b.wall && b.minX > CLOCK.x && b.maxX < STAIRS.first.x0 && b.minZ > 0 && b.height < 2);
  expect(pot.length).toBe(1); expect(STAIRS.first.x0 - pot[0].maxX).toBeLessThan(0.2); expect(STAIRS.second.z0 - pot[0].maxZ).toBeLessThan(0.2);
});

it('has no furniture standing inside other furniture downstairs', () => {
  expect(overlaps(below.boxes.filter((b) => !b.wall)).map(([a, b]) => [below.boxes[a], below.boxes[b]])).toEqual([]);
  expect(STAIRS.second.z0 - CLOCK.z).toBeGreaterThan(0); expect(STAIRS.second.z0 - CLOCK.z).toBeLessThan(0.06);
  expect(CLOCK.x).toBeGreaterThan(STAIRS.second.x1 + 0.3); expect(CLOCK.x).toBeLessThan(STAIRS.second.x0 - 0.3);
});

it('has the shop at the end of the reading nook, wall to wall, and lets nobody walk into it or behind it', () => {
  expect(SHOP.x - SHOP.half).toBeGreaterThan(GROUND_FLOOR.x0); expect(SHOP.x + SHOP.half).toBeLessThan(HALL.x0 - PARTITION); expect(SHOP.stand.z).toBeGreaterThan(SHOP.near);
  const inside = (x: number, z: number): boolean => below.boxes.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
  for (const p of [KEEPER, FORM]) expect(inside(NOOK_END.x + p.x, NOOK_END.z + p.z)).toBe(true);
  for (const x of [GROUND_FLOOR.x0 + 0.02, SHOP.x, HALL.x0 - PARTITION - 0.02]) expect(inside(x, NOOK_END.z - 0.5)).toBe(true);
  for (const [, r] of guests) expect(ground(below, r).filter((p) => p.x < HALL.x0 - PARTITION && p.z > NOOK_END.z - COUNTER.deep)).toEqual([]);
});

it('has plain wood behind the glasses of the bar, and no mirror', () => {
  const shapes: string[] = []; staffedBar(mats).object.traverse((o) => { if (o instanceof Mesh) shapes.push(o.geometry.type); });
  expect(shapes.length).toBeGreaterThan(50); expect(shapes).not.toContain('PlaneGeometry');
});

it('lets nobody walk behind the bar', () => {
  for (const [, r] of guests) expect(ground(below, r).filter((p) => p.z < COUNTERS.below.z + BAR.d && p.z > GAMES.z1 && Math.abs(p.x - COUNTERS.below.x) < BAR.w / 2)).toEqual([]);
});

it('keeps the shopkeeper in sight from all over the nook and from the way in to it, and never draws her for the street, the hall, the games room or upstairs', () => {
  for (const [x, z] of [[SHOP.x, SHOP.stand.z], [SHOP.x, -0.9], [-2.62, -2.8], [-0.3, -3.5]]) expect(shopInSight({ x, y: 1.4, z })).toBe(true);
  for (const [x, y, z] of [[-1, 1.4, 1], [1, 1.4, -2], [-3.6, 1.4, -6], [SHOP.x, 1.4, 6], [-6, 1.4, 1], [SHOP.x, UP + 1.4, 1]]) expect(shopInSight({ x, y, z })).toBe(false);
});

it('leaves half a metre free on both sides of the board, before the telephone and the guest book', () => {
  const { book, phone, board } = PROPS, half = HOUSEBOARD.w / 2 + 0.07;
  expect(board.x - half - (phone.x + 0.31)).toBeGreaterThan(0.5);
  expect(book.x - 0.31 - (board.x + half)).toBeGreaterThan(0.5);
  expect(ARCH.x - ARCH.w / 2 - (book.x + 0.31)).toBeGreaterThan(0.4);
});
