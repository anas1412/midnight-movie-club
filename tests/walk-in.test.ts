import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/player/camera';
import { along, clearOfLeaf, followsGuest, intoEyes, paceTo, pathLength, wayIn } from '../src/player/doorway';
import { propAt } from '../src/world/hall';
import { DOOR, HALL, PORCH } from '../src/world/layout';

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
