import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/player/camera';
import { boxAt, type Bounds } from '../src/world/colliders';

const ROOM: Bounds = { halfWidth: 4, halfDepth: 4, height: 3 }, DT = 1 / 60;
let lens: PerspectiveCamera, view: FollowCamera;
const eye = new Vector3(0, 1.5, 0);
beforeEach(() => { lens = new PerspectiveCamera(); view = new FollowCamera(lens, [], ROOM); });
const run = (seconds: number, at = eye): void => { for (let t = 0; t < seconds; t += DT) view.update(DT, at); };
const ahead = (): Vector3 => lens.getWorldDirection(new Vector3());

describe('the camera behind a guest', () => {
  it('stands off by its arm, over their shoulder, looking the way they do', () => {
    run(3);
    expect(lens.position.distanceTo(eye)).toBeCloseTo(2.6, 2); expect(lens.position.z).toBeGreaterThan(2); expect(lens.position.y).toBeGreaterThan(eye.y);
    expect(ahead().z).toBeCloseTo(-Math.cos(view.pitch), 3); expect(ahead().y).toBeCloseTo(-Math.sin(view.pitch), 3);
  });
  it('turns with the mouse: right for right, down for down, and never over the top', () => {
    view.look(100, 0, 0); run(1); expect(ahead().x).toBeGreaterThan(0.2);
    const { pitch } = view; view.look(0, 100, 0); expect(view.pitch).toBeGreaterThan(pitch); run(1); expect(ahead().y).toBeLessThan(-Math.sin(pitch));
    view.look(0, 1e6, 0); expect(view.pitch).toBe(1.1); view.look(0, -1e6, 0); expect(view.pitch).toBe(-0.6);
  });
  it('is never in a wall, the floor, the ceiling or the furniture, wherever they stand and look', () => {
    const wardrobe = boxAt(1, 1, 1, 0.6, 2.4), table = boxAt(-1, -1, 1, 1, 0.8, 0.5);
    view.setLevel([wardrobe, table], ROOM);
    for (const at of [new Vector3(3.6, 1.5, 3.6), new Vector3(0.3, 1.2, 0.3), new Vector3(-3.7, 1.7, 0), new Vector3(1, 1.4, 1.7)]) for (let yaw = 0; yaw < 6.2; yaw += 0.6) for (const pitch of [-0.6, 0.2, 1.1]) {
      view.yaw = yaw; view.pitch = pitch; view.snap(); run(2, at);
      const p = lens.position;
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(4 - 0.2); expect(p.y).toBeGreaterThan(0.2); expect(p.y).toBeLessThan(2.8);
      expect(p.x > wardrobe.minX && p.x < wardrobe.maxX && p.z > wardrobe.minZ && p.z < wardrobe.maxZ && p.y < wardrobe.height).toBe(false);
    }
  });
  it('glides in and out and never jumps, and comes in faster than it goes back', () => {
    run(3); const off = (): number => lens.position.distanceTo(eye), wall = boxAt(0, 1.5, 4, 0.2, 3), long = off();
    const moves = (boxes: ReturnType<typeof boxAt>[]): number[] => { view.setLevel(boxes, ROOM); return Array.from({ length: 300 }, () => { const from = off(); view.update(DT, eye); return Math.abs(off() - from); }); };
    const into = moves([wall]), short = off(), out = moves([]);
    expect(short).toBeLessThan(1.4); expect(off()).toBeCloseTo(long, 1);
    const half = (steps: number[]): number => { let sum = 0; return steps.findIndex((d) => (sum += d) > (long - short) / 2); };
    expect(Math.max(...into)).toBeLessThan((long - short) / 2); expect(half(out)).toBeGreaterThan(half(into) * 2);
  });
  it('follows softly, but goes straight there when told to', () => {
    run(1); const there = new Vector3(2, 1.5, -2); view.zoom = 0; run(1); view.update(DT, there);
    expect(lens.position.distanceTo(there)).toBeGreaterThan(1); view.snap(); view.update(DT, there); expect(lens.position.distanceTo(there)).toBeLessThan(0.01);
  });
  it('goes to their own eyes in one last turn of the wheel, comes out again in one, and has an end', () => {
    for (let i = 0; i < 3; i++) view.look(0, 0, -1); expect(view.zoom).toBeGreaterThan(0.9);
    view.look(0, 0, -1); expect(view.zoom).toBe(0); expect(view.firstPerson).toBe(true); run(2); expect(view.inside).toBe(true); expect(lens.position.distanceTo(eye)).toBeLessThan(0.01);
    view.look(0, 0, 1); expect(view.zoom).toBe(1.2); expect(view.firstPerson).toBe(false); run(2); expect(view.inside).toBe(false);
    for (let i = 0; i < 20; i++) view.look(0, 0, 1); expect(view.zoom).toBe(4.2);
  });
  it('may look further down with their own eyes, to see themselves', () => { view.zoom = 0; view.look(0, 1e6, 0); expect(view.pitch).toBe(1.35); view.look(0, 0, 1); expect(view.pitch).toBe(1.1); });
});

describe('the camera in another room', () => {
  it('comes along with them, and is kept in by that room\'s own walls', () => {
    run(1); const there = new Vector3(20, 5.5, 20); view.setLevel([], { ...ROOM, x: 20, z: 23, floor: 4 }); view.snap(); run(2, there); expect(lens.position.distanceTo(there)).toBeCloseTo(2.6, 1); view.yaw = Math.PI; run(2, there); expect(lens.position.z).toBeGreaterThan(19.1); expect(lens.position.z).toBeLessThan(19.3);
  });
  it('catches up with somebody who walks away', () => { view.zoom = 0; run(1); const there = new Vector3(2, 1.5, -2); run(1, there); expect(lens.position.distanceTo(there)).toBeLessThan(0.02); });
  it('looks from behind an upturned view as from a level one, at its full arm', () => { view.pitch = 0.5; view.zoom = 1.2; run(3); expect(lens.position.y - eye.y).toBeCloseTo(1.2 * Math.sin(0.5), 2); view.yaw = Math.PI / 2; run(3); expect(lens.position.x).toBeCloseTo(1.2 * Math.cos(0.5), 2); });
  it('turns by the same measure for every move of the mouse', () => { view.look(100, 0, 0); const { yaw } = view; expect(yaw).toBeCloseTo(-0.26); view.look(-200, 50, 0); expect(view.yaw).toBeCloseTo(0.26); expect(view.pitch).toBeCloseTo(0.33); });
});
