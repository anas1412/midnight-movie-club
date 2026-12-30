import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { clearLine, wayRound, type Spot } from '../src/player/route';
import { looksAt, standPoint, type Seat } from '../src/player/seats';
import type { Materials } from '../src/render/materials/library';
import { boxAt, overlaps, PANELLING, pushOut, type Box } from '../src/world/colliders';
import { FIXTURES, LAYOUT, SPAWN, STAIR_PATH, STANDING } from '../src/world/layout';
import type { Prop } from '../src/world/prop';
import { bar, MINI_BAR } from '../src/world/props/bar';
import { cocktailTable } from '../src/world/props/cocktail-table';
import { bookshelf } from '../src/world/props/bookshelf';
import { palm, sideTable } from '../src/world/props/comforts';
import { futon } from '../src/world/props/futon';

const plain = new MeshBasicMaterial();
const mats = new Proxy({}, { get: (_, k) => (k === 'brass' ? plain : () => plain) }) as unknown as Materials;
const make: Record<string, (m: Materials) => Prop> = { futon, cocktail: cocktailTable, bookshelf, palm: (m) => palm(m, { seed: 2, tall: 1.1 }), cornerPalm: (m) => palm(m, { seed: 5, tall: 1.3 }), popcorn: (m) => sideTable(m, 'popcorn'), champagne: (m) => sideTable(m, 'champagne'), minibar: (m) => bar(m, MINI_BAR) };

const SOLID: Record<string, [w: number, d: number]> = { lampA: [0.4, 0.4], lampB: [0.4, 0.4], gramophone: [0.76, 0.76] };

const boxes: Box[] = FIXTURES.map((f) => boxAt(f.x, f.z, f.w, f.d, f.h)), seats: Seat[] = [];
for (const at of LAYOUT) {
  const [w, d] = SOLID[at.prop] ?? [];
  if (w) boxes.push(boxAt(at.x, at.z, w, d, 1, at.yaw));
  const prop = make[at.prop]?.(mats);
  if (!prop) continue;
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  for (const b of prop.boxes) boxes.push(boxAt(at.x + b.x * c + b.z * s, at.z - b.x * s + b.z * c, b.w, b.d, b.h, at.yaw));
  for (const seat of prop.seats) seats.push({ ...seat, id: seats.length, x: at.x + seat.x * c + seat.z * s, z: at.z - seat.x * s + seat.z * c, yaw: at.yaw, occupant: null,
    ...(seat.from && { stand: { x: at.x + (seat.x + seat.from[0]) * c + (seat.z + seat.from[1]) * s, z: at.z - (seat.x + seat.from[0]) * s + (seat.z + seat.from[1]) * c } }) });
}
const inside = (r: number) => (p: Spot): boolean => Math.abs(p.x) <= 4.44 - r && Math.abs(p.z) <= 3.94 - r;

describe("the cinema's seats", () => {
  it('are eight, and nothing stands inside anything else', () => {
    expect(seats.length).toBe(8);
    expect(overlaps(boxes)).toEqual([]);
  });
  it('are for talking: everybody has somebody else before them, across the ring and no further', () => {
    for (const s of seats) expect(seats.some((o) => {
      const dx = o.x - s.x, dz = o.z - s.z, far = Math.hypot(dx, dz), faces = (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / far, back = -(dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) / far;
      return o !== s && far < 6.3 && faces > 0.35 && back > 0.35;
    }), `seat ${s.id}`).toBe(true);
  });
  it('leave nobody with their back to the stairs: whoever comes up them is in sight of every one', () => {
    const top = STAIR_PATH[STAIR_PATH.length - 1];
    for (const s of seats) { const dx = top.x - s.x, dz = top.z - s.z; expect((dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / Math.hypot(dx, dz), `seat ${s.id}`).toBeGreaterThan(0); }
  });
  it('are for films too: the picture is within a turn of the head from every one', () => {
    for (const s of seats) { const dx = -s.x, dz = -3.93 - s.z; expect(Math.acos((dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / Math.hypot(dx, dz)), `seat ${s.id}`).toBeLessThan(1); }
  });
  it('can each be taken from in front of it by looking at it, the gramophone beside one or not, and the gramophone by looking at that', () => {
    const horn = LAYOUT.find((p) => p.prop === 'gramophone')!;
    for (const s of seats) {
      const from = standPoint(s, 0.95), toward = (p: Spot): number => Math.atan2(from.x - p.x, from.z - p.z);
      expect(looksAt(from, toward(s), horn, s), `seat ${s.id}`).toBe(false);
      expect(looksAt(from, toward(horn), horn, s), `the gramophone from seat ${s.id}`).toBe(true);
    }
  });
  it('leave room to stand for all who come up the stairs', () => {
    for (const s of STANDING) { const p = { x: s.x, z: s.z }; pushOut(p, 0.3, boxes, { halfWidth: 4.44 + PANELLING, halfDepth: 3.94 + PANELLING, height: 3 }); expect(p).toEqual({ x: s.x, z: s.z }); }
  });
});

describe('the way to a seat', () => {
  it('knows a clear line from a blocked one', () => {
    const box = [boxAt(0, 0, 1, 1, 1)];
    expect(clearLine({ x: -2, z: 0 }, { x: 2, z: 0 }, 0.2, box)).toBe(false);
    expect(clearLine({ x: -2, z: 0.71 }, { x: 2, z: 0.71 }, 0.2, box)).toBe(true);
    expect(clearLine({ x: 0, z: 0 }, { x: 0, z: 0 }, 0.2, box)).toBe(false);
  });

  it.each([0.2, 0.3, 0.36])('goes round the furniture, never through it, from wherever a guest %f wide can have walked', (r) => {
    let tried = 0;
    for (const seat of seats) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, from = { x: seat.x + Math.sin(a) * 1.4, z: seat.z + Math.cos(a) * 1.4 };
      if (!inside(r)(from) || !clearLine(from, from, r, boxes) || !wayRound(SPAWN, from, r, boxes, inside(r), 20)) continue;
      const to = standPoint(seat, 0.95), way = wayRound(from, to, r, boxes, inside(r), 9);
      expect(way, `seat ${seat.id} from ${from.x.toFixed(2)}, ${from.z.toFixed(2)}`).not.toBeNull();
      expect(way![way!.length - 1]).toEqual(to);
      [from, ...way!].reduce((p, q) => { expect(clearLine(p, q, r - 0.03, boxes)).toBe(true); return q; });
      tried++;
    }
    expect(tried).toBeGreaterThan(60);
  });
});
