import { BoxGeometry, Box3, Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { through, ViewThrough } from '../src/render/view-through';
import { ARCH, GAMES, MIRROR, WELL } from '../src/world/layout';
import { CINEMA, GAMES_ROOM, HALLWAY, mirrorInSight, OPENINGS, PARLOUR, reflectedEye, roomOf, seesBarman, standsIn } from '../src/world/openings';

const at = (x: number, y: number, z: number, size = 0.4): Mesh => { const m = new Mesh(new BoxGeometry(size, size, size)); m.position.set(x, y, z); return m; };
const boxed = (m: Mesh): Box3 => new Box3().setFromObject(m);
const house = (...things: Mesh[]): ViewThrough => { const v = new ViewThrough(OPENINGS, roomOf, standsIn), root = new Group(); root.add(...things); v.learn([root]); return v; };
const drawn = (m: Mesh): boolean => m.layers.mask !== 0;

describe('What can be seen through the doorways', () => {
  it('knows which room a thing and an eye are in, and leaves what stands between two rooms alone', () => {
    expect([at(0, 1, -8), at(0, 1, -2.5), at(-3.8, 1, 2), at(0, 1, 2), at(0, 4.5, 0)].map((m) => roomOf(boxed(m)))).toEqual([GAMES_ROOM, PARLOUR, PARLOUR, HALLWAY, CINEMA]);
    expect(roomOf(new Box3(new Vector3(1.49, 1.75, -4.16), new Vector3(3.59, 2.2, -4.12))), 'the glass sunk into the wall behind the bar').toBe(PARLOUR);
    expect([at(0, 1, -4.6, 0.6), at(0, 1, -1, 1), at(-2.6, 1, 1, 1), at(0, 3.4, 0, 1)].map((m) => roomOf(boxed(m)))).toEqual([null, null, null, null]);
    expect([[0, 1.6, -8], [0, 1.6, -2.5], [-3.8, 1.6, 2], [0, 1.6, 2], [0, 5, 0]].map(([x, y, z]) => standsIn({ x, y, z }))).toEqual([GAMES_ROOM, PARLOUR, PARLOUR, HALLWAY, CINEMA]);
    expect([[0, 1.6, -4.2], [0, 1.6, -1.05], [0, 3.2, 0]].map(([x, y, z]) => standsIn({ x, y, z }))).toEqual([null, null, null]);
  });
  it('draws what a doorway shows and leaves out what the wall hides', () => {
    const ahead = at(GAMES.door.x, 1.2, -2.6), aside = at(-3.6, 1.2, -2.6), here = at(3, 1, -9), up = at(-3, 4.5, -2), view = house(ahead, aside, here, up);
    const back = view.hide(new Vector3(GAMES.door.x, 1.6, -7));
    expect([ahead, aside, here, up].map(drawn)).toEqual([true, false, true, false]);
    back();
    expect([ahead, aside, here, up].map(drawn)).toEqual([true, true, true, true]);
  });
  it('sees the hall from the parlour only through the arch, and the cinema only through the stairwell', () => {
    const hall = at(ARCH.x, 1.2, 0.6), corner = at(-2, 1.2, 3), over = at((WELL.x0 + WELL.x1) / 2, 4.6, 3.4), far = at(-3.5, 4.6, -2.5), view = house(hall, corner, over, far);
    view.hide(new Vector3(ARCH.x, 1.6, -3))();
    let back = view.hide(new Vector3(ARCH.x, 1.6, -3));
    expect([hall, corner].map(drawn)).toEqual([true, false]);
    back();
    back = view.hide(new Vector3((WELL.x0 + WELL.x1) / 2, 1.6, 2.6));
    expect([hall, corner, over, far].map(drawn)).toEqual([true, true, true, false]);
    back();
  });
  it('hides nothing while the view is inside a doorway', () => {
    const things = [at(0, 1, -8), at(-3, 1, -2.5), at(0, 1, 2)], view = house(...things);
    view.hide(new Vector3(GAMES.door.x, 1.6, -4.2));
    expect(things.map(drawn)).toEqual([true, true, true]);
  });
  it('keeps what only the mirror shows', () => {
    const hall = new Vector3(-1, 1.6, -0.2), shown = at(3.1, 0.8, -1.9), view = house(shown);
    let back = view.hide(hall);
    const alone = drawn(shown);
    back();
    back = view.hide(hall, { eye: reflectedEye(hall), room: HALLWAY });
    const seen = drawn(shown);
    back();
    expect(alone || seen).toBe(seen);
    expect(reflectedEye(hall).x).toBeLessThan(MIRROR.x);
  });
  it('draws the mirror only where it can be seen from', () => {
    const from = (x: number, y: number, z: number): boolean => mirrorInSight(new Vector3(x, y, z));
    expect([from(0, 1.6, 2), from(0, 1.6, 6), from(4.2, 1.6, -2.6)]).toEqual([true, true, true]);
    expect([from(GAMES.door.x, 1.6, -5), from(-3.6, 1.6, 1.6), from(-1, 1.6, -2.5)]).toEqual([false, false, false]);
  });
  it('sees the bartender from the games room only through the door', () => {
    expect([seesBarman({ x: 0, y: 1.6, z: 1 }), seesBarman({ x: -0.6, y: 1.6, z: -5.2 }), seesBarman({ x: 3.5, y: 1.6, z: -5 })]).toEqual([true, true, false]);
  });
  it('never leaves out a thing with a straight line to it', () => {
    const door = OPENINGS[0], eye = new Vector3(-2, 1.6, -8);
    for (let i = 0; i < 200; i++) {
      const on = door[0].clone().lerp(door[2], 0).set(door[0].x + (door[1].x - door[0].x) * ((i * 7) % 20) / 19, 0.05 + ((i * 3) % 10) / 5, door[0].z), to = on.clone().sub(eye).multiplyScalar(1.1 + (i % 9) / 6).add(eye);
      expect(through(eye, door, new Box3().setFromCenterAndSize(to, new Vector3(0.1, 0.1, 0.1)))).toBe(true);
    }
  });
});
