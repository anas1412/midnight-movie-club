import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { clearLine, wayRound, type Spot } from '../src/player/route';
import { standPoint, type Seat } from '../src/player/seats';
import type { Materials } from '../src/render/materials/library';
import { boxAt, type Box } from '../src/world/colliders';
import { FIXTURES, LAYOUT } from '../src/world/layout';
import type { Prop } from '../src/world/prop';
import { armchair, wingback } from '../src/world/props/chairs';
import { futon } from '../src/world/props/futon';

const plain = new MeshBasicMaterial();
const mats = { wood: () => plain, velvet: () => plain, leather: () => plain, brass: plain } as unknown as Materials;
const make: Record<string, (m: Materials) => Prop> = { futon, wingback, armchair };

/** The cinema's seats where they stand, as the game places them (world/room.ts). */
const boxes: Box[] = FIXTURES.map((f) => boxAt(f.x, f.z, f.w, f.d, f.h)), seats: Seat[] = [];
for (const at of LAYOUT) {
  const prop = make[at.prop]?.(mats);
  if (!prop) continue;
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  for (const b of prop.boxes) boxes.push(boxAt(at.x + b.x * c + b.z * s, at.z - b.x * s + b.z * c, b.w, b.d, b.h, at.yaw));
  for (const seat of prop.seats) seats.push({ ...seat, id: seats.length, x: at.x + seat.x * c + seat.z * s, z: at.z - seat.x * s + seat.z * c, yaw: at.yaw, occupant: null });
}
const inside = (r: number) => (p: Spot): boolean => Math.abs(p.x) <= 4.44 - r && Math.abs(p.z) <= 3.94 - r;

describe('the way to a seat', () => {
  it('knows a clear line from a blocked one', () => {
    const box = [boxAt(0, 0, 1, 1, 1)];
    expect(clearLine({ x: -2, z: 0 }, { x: 2, z: 0 }, 0.2, box)).toBe(false);
    expect(clearLine({ x: -2, z: 0.71 }, { x: 2, z: 0.71 }, 0.2, box)).toBe(true);
    expect(clearLine({ x: 0, z: 0 }, { x: 0, z: 0 }, 0.2, box)).toBe(false);
  });

  it.each([0.2, 0.3, 0.36])('goes round the furniture, never through it, for a guest %f wide', (r) => {
    let tried = 0;
    for (const seat of seats) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, from = { x: seat.x + Math.sin(a) * 1.4, z: seat.z + Math.cos(a) * 1.4 };
      if (!inside(r)(from) || !clearLine(from, from, r, boxes)) continue;
      const to = standPoint(seat, 0.95), way = wayRound(from, to, r, boxes, inside(r), 9);
      expect(way, `seat ${seat.id} from ${from.x.toFixed(2)}, ${from.z.toFixed(2)}`).not.toBeNull();
      expect(way![way!.length - 1]).toEqual(to);
      [from, ...way!].reduce((p, q) => { expect(clearLine(p, q, r - 0.03, boxes)).toBe(true); return q; });
      tried++;
    }
    expect(tried).toBeGreaterThan(60);
  });
});
