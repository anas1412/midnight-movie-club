import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Character } from '../src/characters/character';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player } from '../src/player/controller';

const DT = 1 / 60, DOORSTEP = { x: 0, z: 4.9, yaw: Math.PI }, BAR = { x: -2.2, z: 1.2, yaw: 1.5, gazeYaw: 0, gazePitch: 0, y: 0 };

function guest() {
  const group = { visible: false }, stood: { x: number; z: number }[] = [];
  const body = { name: 'x', radius: 0.3, tailReach: 0.1, noseReach: 0.3, height: 1.4, group, leaveCard() {}, eyes: (v: Vector3) => v, anchor: (v: Vector3) => v, update() {},
    place: (x: number, z: number) => { stood.push({ x, z }); } } as unknown as Character;
  const view = { yaw: 0, pitch: 0, firstPerson: false, snap() {}, update() {} } as unknown as FollowCamera;
  const p = new Player(body, { axis: () => ({ x: 0, z: 0 }), isHeld: () => false } as unknown as Input, view, [], { halfWidth: 1e3, halfDepth: 1e3, height: 3 }, [], DOORSTEP);
  p.setPresent(true);
  return { p, group, stood };
}

describe('a guest who was in the room before you', () => {
  it('is not seen until it is known where they are, however long that takes', () => {
    const { p, group } = guest();
    for (let i = 0; i < 90; i++) { p.update(DT); expect(group.visible).toBe(false); }
    p.hear(BAR); p.update(DT);
    expect(group.visible).toBe(true);
  });
  it('is in their own place from the first picture, turned the right way and on the right floor, and never comes from the door', () => {
    const { p, stood } = guest();
    p.hear({ ...BAR, y: 0.8 }); p.update(DT);
    expect(stood).toHaveLength(1);
    expect(stood[0].x).toBeCloseTo(BAR.x, 6); expect(stood[0].z).toBeCloseTo(BAR.z, 6);
    expect(p.yaw).toBeCloseTo(BAR.yaw, 6); expect(p.floor).toBeCloseTo(0.8, 6);
  });
  it('walks from there on, and does not jump from word to word', () => {
    const { p } = guest();
    p.hear(BAR); p.update(DT);
    p.hear({ ...BAR, x: BAR.x + 0.2 }); p.update(DT);
    expect(p.x).toBeGreaterThan(BAR.x); expect(p.x).toBeLessThan(BAR.x + 0.1);
  });
  it('is unknown again once they have left, so whoever comes next as that animal is not seen at the door', () => {
    const { p, group } = guest();
    p.hear(BAR); p.update(DT);
    p.setPresent(false); p.setPresent(true); p.update(DT);
    expect(group.visible).toBe(false);
    p.hear({ ...BAR, x: 3 }); p.update(DT);
    expect(p.x).toBeCloseTo(3, 6);
  });
  it('stays in sight when they change into another animal, but only if they were', () => {
    const was = guest(), now = guest();
    now.p.standInFor(was.p); now.p.update(DT); expect(now.group.visible).toBe(false);
    was.p.hear(BAR); now.p.standInFor(was.p); now.p.update(DT);
    expect(now.group.visible).toBe(true); expect(now.p.x).toBeCloseTo(BAR.x, 6);
  });
});

it('your own guest is always seen, though nobody tells you where it is', () => {
  const { p, group } = guest();
  p.active = true; p.update(DT);
  expect(group.visible).toBe(true);
});
