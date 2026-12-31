import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/player/camera';
import { along, clearOfLeaf, followsGuest, glide, intoEyes, leafTouches, opensAfter, paceTo, pathLength, rounded, wayIn, wayOut } from '../src/player/doorway';
import { propAt } from '../src/world/hall';
import { DOOR, DOORWAY, HALL, PORCH } from '../src/world/layout';

const LEAF = { x: -DOOR.w / 2, z: HALL.z1, w: DOOR.w }, OPEN = 2.6;
const INNER = HALL.z1, HINGE = -DOOR.w / 2, FULL = 1.15;

describe('the view that follows a guest in from the street', () => {
  it('starts where the street left it and ends wholly behind the guest', () => { expect(followsGuest(0)).toBe(0); expect(followsGuest(3.4)).toBe(1); expect(followsGuest(60)).toBe(1); });
  it('only ever moves towards the guest, and neither starts nor stops with a jerk', () => {
    const at = Array.from({ length: 241 }, (_, i) => followsGuest(i / 60)), pace = at.slice(1).map((v, i) => (v - at[i]) * 60);
    expect(Math.min(...pace)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...pace)).toBeLessThan(0.6);
    expect(Math.max(...pace.slice(1).map((v, i) => Math.abs(v - pace[i])))).toBeLessThan(0.01);
  });
  it('is behind the guest before it comes to the door itself', () => { expect(along(wayIn(PORCH, { x: 0.3, z: 0.68 }, INNER), (3.4 - 0.45) * FULL).z + 2.4).toBeGreaterThan(INNER + 0.6); });
  it('glides into their eyes at the end when that is how they look, and is there when they stand', () => { expect(intoEyes(2.4)).toBe(0); expect(intoEyes(1.2)).toBeCloseTo(0.5); expect(intoEyes(0)).toBe(1); });
  it('stands off at once when told to, with nothing left to glide', () => {
    const lens = new PerspectiveCamera(), view = new FollowCamera(lens, [], { halfWidth: 9, halfDepth: 9, height: 9 }), eye = new Vector3(0, 1.5, 0);
    view.standOff(0); view.update(1 / 60, eye); expect(lens.position.distanceTo(eye)).toBeCloseTo(0);
    view.standOff(2); view.update(1 / 60, eye); expect(lens.position.distanceTo(eye)).toBeCloseTo(2);
  });
});

describe('a guest who walks in by themselves', () => {
  it('slows down before they stop, and does stop', () => {
    expect(paceTo(5, FULL)).toBe(FULL); expect(paceTo(0.2, FULL)).toBeLessThan(FULL * 0.6); expect(paceTo(0, FULL)).toBeGreaterThan(0);
    let left = pathLength(wayIn(PORCH, { x: 0.3, z: 0.68 }, INNER)), t = 0;
    for (; left > 0 && t < 20; t += 1 / 60) left -= paceTo(left, FULL) / 60;
    expect(t).toBeLessThan(6);
  });
  it('comes to stand where nothing in the hall asks for them yet', () => { expect(propAt(0.3, 0.68)).toBeNull(); });
});

describe('the leaf of the front door', () => {
  const reach = DOOR.w + 0.12;
  it('needs the view out of its swing: most at the hinge, less further along, nothing past its edge', () => {
    expect(clearOfLeaf(HINGE, INNER, HINGE, reach)).toBeCloseTo(INNER - reach);
    expect(clearOfLeaf(0.3, INNER, HINGE, reach)).toBeGreaterThan(clearOfLeaf(0, INNER, HINGE, reach));
    expect(clearOfLeaf(HINGE + 2, INNER, HINGE, reach)).toBe(INNER);
  });
  it('can shut behind the guest without moving the view that stands off them', () => { expect(0.68 + 2.6 * Math.cos(0.22)).toBeLessThan(clearOfLeaf(0.3, INNER, HINGE, reach)); });
});

describe('a guest who leaves by the front door', () => {
  const spots = [[0, 3.4], [0.1, 3.66], [-0.7, 3.5], [0.7, 3.5], [0.3, 3.2], [-0.75, 3.1]].map(([x, z]) => ({ x, z }));
  const walked = (path: { x: number; z: number }[], from: number, to: number) => Array.from({ length: 101 }, (_, i) => along(path, from + ((to - from) * i) / 100));
  it.each([0.2, 0.25, 0.34])('steps back to where the door can swing past them, and goes out clear of leaf and frame, when they are %f m wide each way', (r) => {
    for (const from of spots) {
      const { path, waits } = wayOut(from, PORCH, r, LEAF), wait = along(path, waits);
      expect(path[0]).toEqual(from);
      for (let a = 0; a <= OPEN; a += 0.05) expect(leafTouches(wait, r, a, LEAF)).toBe(false);
      for (const p of walked(path, waits, pathLength(path))) {
        expect(leafTouches(p, r, OPEN, LEAF)).toBe(false);
        if (p.z > INNER && p.z < INNER + DOORWAY.depth) expect(Math.abs(p.x) + r).toBeLessThan(DOORWAY.w / 2);
      }
      expect(along(path, 99)).toMatchObject(PORCH);
    }
  });
  it('does not step back when the door already misses them', () => { expect(wayOut({ x: 0.7, z: 3.06 }, PORCH, 0.2, LEAF).waits).toBe(0); });
  it('comes round from behind the hinges before the door opens there', () => { expect(opensAfter({ x: -0.7, z: 3.5 }, 1)).toBeCloseTo(0.7); expect(opensAfter({ x: 0, z: 3.5 }, 1)).toBe(0); });
  it('turns corners in a curve that keeps both ends of the way', () => {
    const way = [{ x: 0, z: 0 }, { x: 0, z: 2 }, { x: 2, z: 2 }], bent = rounded(way), yaws = walked(bent, 0, pathLength(bent) - 0.01).map((p) => p.yaw);
    expect([bent[0], bent.at(-1)]).toEqual([way[0], way[2]]);
    expect(Math.max(...yaws.slice(1).map((y, i) => Math.abs(y - yaws[i])))).toBeLessThan(0.4);
  });
  it('is followed by a view that starts at the speed it had and stops at the street', () => {
    expect([glide(1, 3, 7, 0), glide(1, 3, 7, 1)]).toEqual([1, 7]);
    expect((glide(1, 3, 7, 1e-4) - 1) / 1e-4).toBeCloseTo(3, 1); expect((7 - glide(1, 3, 7, 1 - 1e-4)) / 1e-4).toBeCloseTo(0, 1);
  });
  it('lets the view swing out from a wall gently, not at a rush', () => {
    const lens = new PerspectiveCamera(), view = new FollowCamera(lens, [], { halfWidth: 9, halfDepth: 9, height: 9 }), eye = new Vector3(0, 1.5, 0), far: number[] = [];
    view.standOff(0.5); view.zoom = 2.6; view.calm = true;
    for (let i = 0; i < 240; i++) { view.update(1 / 60, eye); far.push(lens.position.distanceTo(eye)); }
    expect(Math.max(...far.slice(1).map((v, i) => v - far[i])) * 60).toBeLessThan(2.3); expect(far[0]).toBeLessThan(0.51); expect(far.at(-1)).toBeCloseTo(2.6, 1);
  });
});
