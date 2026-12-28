import { describe, expect, it } from 'vitest';
import { clearLine, wayRound, type Spot } from '../src/player/route';
import { looksAt, nearestFreeSeat, standPoint, type Seat } from '../src/player/seats';
import { backed, boxAt, castArm, overlaps, PANELLING, pushApart, pushOut, type Bounds, type Box } from '../src/world/colliders';

const seat = (id: number, x: number, z: number, more: Partial<Seat> = {}): Seat => ({ id, x, y: 0, z, yaw: 0, tail: 1, width: 0.6, front: 0.3, arm: 0, occupant: null, ...more });
const ROOM: Bounds = { halfWidth: 5, halfDepth: 4, height: 3 };
const QUARTER = Math.PI / 4, close = (p: Spot, x: number, z: number): void => { expect(p.x).toBeCloseTo(x, 6); expect(p.z).toBeCloseTo(z, 6); };
const within = (p: Spot, b: Box, r: number): boolean => {
  const t = b.turn ?? { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, hw: (b.maxX - b.minX) / 2, hd: (b.maxZ - b.minZ) / 2, c: 1, s: 0 }, dx = p.x - t.x, dz = p.z - t.z;
  return Math.abs(dx * t.c - dz * t.s) < t.hw + r - 1e-6 && Math.abs(dx * t.s + dz * t.c) < t.hd + r - 1e-6;
};

describe('a seat', () => {
  it('offered is the nearest free one within reach, on both axes', () => {
    const seats = [seat(0, 3, 3), seat(1, 3, 2), seat(2, 2, 3.4)];
    expect(nearestFreeSeat(seats, 3, 2.8)!.id).toBe(0); expect(nearestFreeSeat(seats, 3, 2.3)!.id).toBe(1); seats[0].occupant = 'Owl'; expect(nearestFreeSeat(seats, 2.7, 3.1)!.id).toBe(2);
    expect(nearestFreeSeat(seats, 3, 0.4)).toBeNull(); expect(nearestFreeSeat(seats, 3, 0.4, 2)!.id).toBe(1); expect(nearestFreeSeat(seats, -3, -2)).toBeNull(); expect(nearestFreeSeat([], 0, 0)).toBeNull();
  });
  it('is got up from in front, whichever way it faces, or where its maker says', () => {
    close(standPoint(seat(0, 2, 3)), 2, 3.95); close(standPoint(seat(0, 2, 3, { yaw: Math.PI / 2 }), 0.5), 2.5, 3); close(standPoint(seat(0, 2, 3, { yaw: Math.PI }), 1), 2, 2);
    const stand = { x: 7, z: 8 }, at = standPoint(seat(0, 2, 3, { stand })); expect(at).toEqual(stand); expect(at).not.toBe(stand);
  });
  it('is chosen by the way somebody looks, not by which is nearer', () => {
    const me = { x: 1, z: 1 }, north = { x: 1, z: -8 }, south = { x: 1, z: 2 }, east = { x: 2, z: 1 }, west = { x: -8, z: 1 };
    expect([looksAt(me, 0, north, south), looksAt(me, Math.PI, north, south), looksAt(me, Math.PI / 2, west, east), looksAt(me, -Math.PI / 2, west, east)]).toEqual([true, false, true, false]); expect(looksAt(me, 0, me, south)).toBe(true);
  });
});

describe('the way round the furniture', () => {
  const table = boxAt(1, 1, 2, 1, 0.8), turned = boxAt(1, 1, 2, 1, 0.8, QUARTER);
  it('is straight where nothing is in it, and close by is not in it', () => {
    expect(clearLine({ x: -1, z: 1 }, { x: 3, z: 1 }, 0.3, [table])).toBe(false); expect(clearLine({ x: 1, z: -1 }, { x: 1, z: 3 }, 0.3, [table])).toBe(false);
    for (const z of [0.21, 1.79]) expect(clearLine({ x: -1, z }, { x: 3, z }, 0.3, [table]), `${z}`).toBe(false); for (const z of [0.19, 1.81]) expect(clearLine({ x: -1, z }, { x: 3, z }, 0.3, [table]), `${z}`).toBe(true);
    for (const x of [-0.31, 2.31]) expect(clearLine({ x, z: -1 }, { x, z: 3 }, 0.3, [table]), `${x}`).toBe(true); expect(clearLine({ x: -3, z: 1 }, { x: -1, z: 1 }, 0.3, [table])).toBe(true);
    expect(clearLine({ x: 2, z: 0 }, { x: 0, z: 2 }, 0, [turned])).toBe(false); expect(clearLine({ x: 0, z: -0.2 }, { x: -0.2, z: 0 }, 0, [turned])).toBe(true);
  });
  it('goes round what is, never through it, by the shorter side', () => {
    for (const box of [table, turned]) for (const [a, b] of [[{ x: -1, z: 0.9 }, { x: 3, z: 0.9 }], [{ x: 1.4, z: -1 }, { x: 1.4, z: 3 }], [{ x: -1, z: -1 }, { x: 3, z: 3 }]]) {
      const way = wayRound(a, b, 0.3, [box], () => true, 20)!; expect(way.length).toBeGreaterThan(1); expect(way.at(-1)).toEqual(b);
      let from = a, long = 0; for (const p of way) { expect(clearLine(from, p, 0.28, [box])).toBe(true); long += Math.hypot(p.x - from.x, p.z - from.z); from = p; }
      expect(long).toBeLessThan(Math.hypot(a.x - b.x, a.z - b.z) * 1.35);
    }
    const [first] = wayRound({ x: -1, z: 0.9 }, { x: 3, z: 0.9 }, 0.3, [table], () => true, 20)!; expect(first.z).toBeLessThan(1); expect(wayRound({ x: 0, z: 3 }, { x: 2, z: 3 }, 0.3, [table], () => true, 20)).toEqual([{ x: 2, z: 3 }]);
  });
  it('is none when it is walled off, too long, or outside the room', () => {
    const a = { x: -1, z: 1 }, b = { x: 3, z: 1 };
    expect(wayRound(a, b, 0.3, [table], () => false, 20)).toBeNull(); expect(wayRound(a, b, 0.3, [table], () => true, 4)).toBeNull(); expect(wayRound(a, b, 0.3, [table], (p) => p.z > 1, 20)!.every((p) => p.z >= 1)).toBe(true); expect(wayRound(a, { x: 1, z: 1 }, 0.3, [table], () => true, 20)).toBeNull();
  });
});

describe('what cannot be walked through', () => {
  it('puts somebody out by the nearest side, and leaves alone whoever is clear', () => {
    const box = boxAt(1, 1, 2, 1, 1);
    for (const [x, z, X, Z] of [[0.1, 1, -0.3, 1], [1.9, 1.1, 2.3, 1.1], [1, 0.6, 1, 0.2], [1.2, 1.4, 1.2, 1.8], [-0.4, 1, -0.4, 1], [2.31, 1, 2.31, 1], [1, 0.19, 1, 0.19], [1, 1.81, 1, 1.81]]) { const p = { x, z }; pushOut(p, 0.3, [box], ROOM); close(p, X, Z); }
  });
  it('does so for furniture that stands askew, to where it touches and no further', () => {
    const box = boxAt(0.5, -0.5, 2, 0.8, 1, 0.5), sides = [0, 0, 0, 0];
    for (let i = 0; i < 400; i++) { const p = { x: -1.2 + (i % 20) * 0.17, z: -2 + Math.floor(i / 20) * 0.15 }, was = { ...p }, had = within(p, box, 0.3); pushOut(p, 0.3, [box], ROOM); expect(within(p, box, 0.3)).toBe(false); if (!had) { expect(p).toEqual(was); continue; } expect(within({ x: p.x + (was.x - p.x) * 0.01, z: p.z + (was.z - p.z) * 0.01 }, box, 0.3)).toBe(true); expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThanOrEqual(0.7 + 1e-6); sides[(p.x > was.x ? 1 : 0) + (p.z > was.z ? 2 : 0)]++; }
    expect(Math.min(...sides)).toBeGreaterThan(5);
  });
  it('is also every wall, wherever the room lies', () => { for (const [x, z] of [[0, 0], [10, -20]]) { const w = 0.3 + PANELLING, a = { x: x + 99, z: z + 99 }, b = { x: x - 99, z: z - 99 }; pushOut(a, 0.3, [], { ...ROOM, x, z }); pushOut(b, 0.3, [], { ...ROOM, x, z }); close(a, x + 5 - w, z + 4 - w); close(b, x - 5 + w, z - 4 + w); } });
  it('is other people, who are stepped round and not into', () => { const p = { x: 1.1, z: 2 }; pushApart(p, 0.3, [{ x: 1, z: 2, r: 0.4 }]); close(p, 1.7, 2); pushApart(p, 0.3, [{ x: 1.7, z: 1.5, r: 0.4 }]); close(p, 1.7, 2.2); pushApart(p, 0.3, [{ x: 1.7, z: 1.5, r: 0.4 }]); close(p, 1.7, 2.2); const same = { x: 1, z: 2 }; pushApart(same, 0.3, [{ x: 1, z: 2, r: 0.4 }]); close(same, 1.7, 2); });
  it('is told apart from what only touches it, askew or not', () => {
    const a = boxAt(0, 0, 2, 2, 1); expect(overlaps([a, boxAt(2, 0, 2, 2, 1), boxAt(0, 2, 2, 2, 1)])).toEqual([]); expect(overlaps([a, boxAt(5, 5, 1, 1, 1), boxAt(1.9, 0, 2, 2, 1)])).toEqual([[0, 2]]);
    expect(overlaps([a, boxAt(1.8, 1.8, 1.4, 1.4, 1, QUARTER)])).toEqual([]); expect(overlaps([a, boxAt(1.8, 0, 1.4, 1.4, 1, QUARTER)])).toEqual([[0, 1]]);
  });
  it('has no back to come out of when it is a wall', () => {
    const wall: Box = { ...boxAt(0, 0, 4, 0.1, 3), wall: true }; for (const side of [1, -1]) { const p = { x: 0, z: side * 0.2 }, b = backed(wall, 0, side); p.z = -side * 0.5; pushOut(p, 0.3, [b], ROOM); expect(Math.sign(p.z)).toBe(side); }
    const post: Box = { ...boxAt(0, 0, 0.1, 4, 3), wall: true }; expect(backed(post, 1, 0)).toMatchObject({ minX: -2.05, maxX: 0.05 }); expect(backed(post, -1, 0)).toMatchObject({ minX: -0.05, maxX: 2.05 }); const box = boxAt(0, 0, 1, 1, 1); expect(backed(box, 9, 9)).toBe(box);
  });
});

describe('how far an arm reaches', () => {
  const from = { x: 0, y: 1.5, z: 0 }, reach = (x: number, y: number, z: number, boxes: Box[] = [], room = ROOM, o = from): number => castArm(o, { x, y, z }, 20, boxes, room, 0.2);
  it('is to each wall, the floor and the ceiling, wherever the room lies', () => {
    expect([reach(1, 0, 0), reach(-1, 0, 0), reach(0, 0, 1), reach(0, 0, -1), reach(0, 1, 0), reach(0, -1, 0)].map((n) => +n.toFixed(6))).toEqual([4.8, 4.8, 3.8, 3.8, 1.3, 1.3]); expect(castArm(from, { x: 1, y: 0, z: 0 }, 2, [], ROOM)).toBe(2);
    const up = { ...ROOM, x: 10, z: 20, floor: 4 }, o = { x: 10, y: 5.5, z: 20 }; expect([reach(1, 0, 0, [], up, o), reach(0, 0, -1, [], up, o), reach(0, 1, 0, [], up, o), reach(0, -1, 0, [], up, o)].map((n) => +n.toFixed(6))).toEqual([4.8, 3.8, 1.3, 1.3]);
  });
  it('is to the furniture in its way, over what is low and past what is beside it', () => {
    const tall = boxAt(2, 0, 1, 1, 2), low = boxAt(2, 0, 1, 1, 1); expect(reach(1, 0, 0, [tall])).toBeCloseTo(1.3); expect(reach(1, 0, 0, [low])).toBeCloseTo(4.8); expect(reach(-1, 0, 0, [tall])).toBeCloseTo(4.8); expect(reach(1, 0, 0, [boxAt(2, 0.71, 1, 1, 2)])).toBeCloseTo(4.8); expect(reach(1, 0, 0, [boxAt(2, 0.69, 1, 1, 2)])).toBeCloseTo(1.3);
    const askew = boxAt(2, 0, 1, 1, 2, QUARTER); expect(reach(1, 0, 0, [askew])).toBeCloseTo(2 - 0.7 * Math.SQRT2); expect(reach(0, 0, 1, [askew])).toBeCloseTo(3.8); expect(reach(1, 0, 0, [tall, boxAt(1.5, 0, 0.2, 1, 2)])).toBeCloseTo(1.2);
  });
});
