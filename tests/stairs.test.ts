import { AmbientLight, Group, MeshBasicMaterial, PointLight, SpotLight, Texture, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Character } from '../src/characters/character';
import type { Face } from '../src/characters/face';
import { radiusOf } from '../src/characters/gesture';
import { DOWN, JUMP, RISE } from '../src/characters/jump';
import { Rig } from '../src/characters/rig';
import { soleOf } from '../src/characters/worn';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player, type Level } from '../src/player/controller';
import type { Materials } from '../src/render/materials/library';
import { quality } from '../src/render/quality';
import { buildHall } from '../src/world/hall';
import { HALL, STAIRS, UP, WELL } from '../src/world/layout';
import { buildRoom } from '../src/world/room';
import { atStairs, closeStairs, crossing, headroomAt, RISER, stairHeight, storeys, treadAt, type Storeys } from '../src/world/stairs';

const plain = new MeshBasicMaterial();
const mats = new Proxy({}, { get: (_, k) => (k === 'maps' ? () => ({}) : ['wood', 'velvet', 'leather', 'felt', 'glow'].includes(String(k)) ? () => plain : plain) }) as unknown as Materials;
const anyPicture = new Proxy({}, { get: () => new Texture() }) as never;
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === 'data' ? new Uint8ClampedArray(4 << 20) : k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
const still = new Proxy({}, { get: () => () => 0 }) as Face;
const DT = 1 / 60, { first, second } = STAIRS;

let house: Storeys;
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
  const hall = buildHall(mats, quality, new PointLight(), anyPicture, anyPicture, new Texture());
  const lights = { fill: new AmbientLight(), lamps: [new SpotLight(), new SpotLight()], hall: new PointLight(), porch: new SpotLight(), moon: new SpotLight() } as never;
  house = storeys(hall, buildRoom(mats, quality, lights, anyPicture, anyPicture, new Texture()));
});
afterAll(() => vi.unstubAllGlobals());

const guests = CAST.map((make) => make());
const named = (name: string): (typeof guests)[number] => guests.find((g) => g.name === name)!;
function climber(spec = named('Fox'), height = 1.65) {
  const rig = new Rig(spec.bones), group = new Group(), animator = new Animator(rig, spec, still, null, 0.6), soles = soleOf(spec), v = new Vector3();
  group.add(rig.root);
  const body = {
    name: spec.name, radius: radiusOf(rig), tailReach: 1, noseReach: 0.3, height, group,
    place: (x: number, z: number, yaw: number, y: number) => { group.position.set(x, y, z); group.rotation.set(0, yaw, 0); },
    update: (dt: number, m: Motion) => animator.update(dt, m, group), anchor: (out: Vector3) => out.copy(group.position),
  } as unknown as Character;
  const keys = { x: 0, z: 0, run: false }, view = { yaw: 0, pitch: 0, firstPerson: false, snap: () => {}, update: () => {} };
  const p = new Player(body, { axis: () => keys, isHeld: () => keys.run } as unknown as Input, view as unknown as FollowCamera, [], house.hall.bounds, [], { x: 0, z: 0, yaw: 0 });
  p.present = true; p.active = true; p.tread = treadAt; p.headroom = headroomAt;
  let level: Level = house.hall;
  p.crossing = (_, to) => { const next = crossing(level, house, to); if (next !== level) p.setLevel((level = next)); };
  const on = (l: Level, x: number, z: number, yaw: number): void => { p.standAt(x, z, yaw); view.yaw = yaw + Math.PI; p.setLevel((level = l)); };
  const run = (seconds: number, each?: () => void): void => { for (let i = 0; i < Math.round(seconds / DT); i++) { p.update(DT); each?.(); } };
  const feet = () => {
    group.updateMatrixWorld(true);
    return ['L', 'R'].map((s) => soles.map((q) => { v.set(0, q.y, q.z).applyMatrix4(rig.bone(`foot${s}`).matrixWorld); return { x: v.x, z: v.z, y: v.y - q.r }; }));
  };
  const gaps = (): number[] => feet().map((f) => Math.min(...f.map((q) => q.y - Math.max(...around(q, 0.012, p.floor)))));
  return { p, keys, view, on, run, feet, gaps, group, get level() { return level; } };
}
const around = (q: { x: number; z: number }, d: number, floor: number): number[] => [treadAt(q.x - d, q.z, floor), treadAt(q.x + d, q.z, floor), treadAt(q.x, q.z - d, floor), treadAt(q.x, q.z + d, floor)];
const sunk = (q: { x: number; y: number; z: number }, floor: number): number => {
  const over = treadAt(q.x, q.z, floor) - q.y;
  if (over <= 0) return 0;
  for (let d = 0.005; d < over; d += 0.005) if (around(q, d, floor).some((y) => y <= q.y + 0.002)) return d;
  return over;
};
const UPWARD = 0, DOWNWARD = Math.PI, LEFTWARD = -Math.PI / 2;
const PACES = [['standing', 0, false], ['walking', 1, false], ['running', 1, true]] as const;

describe('stairs that wait for the cinema', () => {
  it('stop a guest at the foot until it is ready, and then never again', () => {
    const before = [...house.hall.boxes], open = closeStairs(house), gate = house.hall.boxes.find((b) => !before.includes(b))!;
    expect(gate.minX).toBeLessThanOrEqual(STAIRS.first.x0); expect(gate.maxX).toBeGreaterThanOrEqual(STAIRS.first.x1);
    expect([gate.minZ, gate.height]).toEqual([STAIRS.first.z0, UP]);
    open(); open();
    expect(house.hall.boxes).toEqual(before);
  });
  it('say so to who stands before them', () => {
    const { x0, x1, z0 } = STAIRS.first;
    expect([atStairs((x0 + x1) / 2, z0 - 0.3), atStairs((x0 + x1) / 2, z0 - 2), atStairs(x0 - 1, z0 - 0.3)]).toEqual([true, false, false]);
  });
});

describe('a jump on the stairs', () => {
  it.each(PACES.flatMap(([how, z, run]) => [[how, 'up', UPWARD, 0.7, z, run], [how, 'down', DOWNWARD, 2.7, z, run]] as const))('is had %s, facing %s, and comes down on the stairs', (_how, _way, yaw, from, z, fast) => {
    const c = climber(undefined, 1.2);
    c.on(house.stairs, 4, from, yaw);
    c.keys.z = z; c.keys.run = fast;
    c.run(0.2);
    const start = c.p.floor;
    c.p.jump();
    expect(c.p.jumping).toBe(0);
    let top = 0;
    c.run(DOWN - 0.03, () => { top = Math.max(top, c.group.position.y - c.p.floor); });
    expect(top).toBeCloseTo(RISE, 1);
    c.run(0.05);
    expect(c.p.aloft).toBe(false);
    expect(c.group.position.y).toBe(stairHeight(c.p.x, c.p.z));
    if (z) expect((c.p.floor - start) * (yaw === UPWARD ? 1 : -1)).toBeGreaterThan(0.2); else expect(c.p.floor).toBe(start);
  });
  it('goes on from the hall to the cinema and back without a break, however often it is pressed', () => {
    const c = climber();
    c.on(house.hall, 4, -0.4, UPWARD);
    c.keys.z = 1;
    let last = c.p.floor;
    const on = (): void => { c.p.jump(); expect(Math.abs(c.p.floor - last)).toBeLessThan(0.08); last = c.p.floor; };
    c.run(4, on);
    expect(c.level).toBe(house.stairs);
    expect(c.p.floor).toBeCloseTo(UP / 2, 5);
    c.view.yaw = LEFTWARD + Math.PI;
    c.run(3.2, on);
    expect([c.level === house.room, c.p.floor]).toEqual([true, UP]);
    c.view.yaw = LEFTWARD;
    c.run(3.2, on);
    c.view.yaw = DOWNWARD + Math.PI;
    c.run(4, on);
    expect([c.level === house.hall, c.p.floor]).toEqual([true, 0]);
  });
  it('gets nobody over a railing, through a wall or off the steps, whichever way they run', () => {
    for (let way = 0; way < 16; way++) for (const [x, z] of [[4, 0.8], [4, 2.2], [4, 3.5], [2.6, 3.5], [1.4, 3.5]]) {
      const c = climber(), r = c.p.character.radius;
      c.on(house.stairs, x, z, (way * Math.PI) / 8);
      c.keys.z = 1; c.keys.run = true;
      c.run(1.6, () => {
        c.p.jump();
        if (c.level !== house.stairs) return;
        const { x: px, z: pz } = c.p, inFirst = px >= first.x0 + r, inSecond = pz >= second.z0 + r;
        expect(inFirst || inSecond).toBe(true);
        expect(px).toBeLessThanOrEqual(HALL.x1 - r); expect(pz).toBeLessThanOrEqual(HALL.z1 - r);
        expect(c.p.floor).toBe(stairHeight(px, pz));
        expect(c.group.position.y).toBeGreaterThanOrEqual(c.p.floor);
      });
    }
  });
  it('knocks nobody on the edge of the floor above, and is a whole one where the stairwell is open', () => {
    const tall = 1.65, tops = (z: number): number => { const c = climber(undefined, tall); let top = 0; c.on(house.stairs, 4, z, UPWARD); c.run(0.3); c.p.jump(); c.run(JUMP, () => { top = Math.max(top, c.group.position.y - c.p.floor); }); return top; };
    for (let z = 0.4; z <= WELL.z0 + 0.15; z += 0.1) expect(stairHeight(4, z) + RISER + tall + tops(z)).toBeLessThan(HALL.height);
    expect(tops(1)).toBeCloseTo(RISE, 2);
    expect(tops(WELL.z0 + 0.8)).toBeCloseTo(RISE, 2);
  });
  it('is seen by the others in the room, whole, and down on the same step', () => {
    const me = climber(), other = climber();
    me.on(house.stairs, 4, 0.8, UPWARD); other.p.active = false;
    let n = 0, top = 0;
    const both = (seconds: number): void => { for (let i = 0; i < seconds / DT; i++) {
      me.run(DT);
      if (n++ % 4 === 0) other.p.remote = { x: me.p.x, z: me.p.z, yaw: me.p.yaw, gazeYaw: 0, gazePitch: 0, y: me.p.floor, ...(me.p.jumping !== null && { jump: me.p.jumping }) };
      other.run(DT);
      top = Math.max(top, other.group.position.y - other.p.floor);
    } };
    both(1);
    me.keys.z = 1; me.p.jump();
    both(0.7);
    me.keys.z = 0;
    both(1.5);
    expect(top).toBeCloseTo(RISE, 1);
    expect(other.p.floor).toBeCloseTo(me.p.floor, 3);
    for (const g of other.gaps()) expect(g).toBeLessThan(0.012);
    for (const q of other.feet().flat()) expect(sunk(q, other.p.floor)).toBeLessThan(0.012);
  });
});

describe.each(guests.map((g) => [g.name, g] as const))('the feet of the %s', (_name, spec) => {
  it('stand on the steps, not in them or above them, before a jump and after it, wherever on the stairs', () => {
    for (const [yaw, x, z] of [[UPWARD, 4, 1.2], [DOWNWARD, 4, 1.2], [LEFTWARD, 4, 1.2], [LEFTWARD, 2.4, 3.5], [LEFTWARD + Math.PI, 2.4, 3.5]]) for (let k = 0; k < 6; k++) {
      const c = climber(spec), along = k * 0.05, stood = (): void => {
        for (const g of c.gaps()) expect(g).toBeLessThan(0.012);
        for (const q of c.feet().flat()) expect(sunk(q, c.p.floor)).toBeLessThan(0.012);
      };
      c.on(house.stairs, z > second.z0 ? x + along : x, z > second.z0 ? z : z + along, yaw);
      c.run(0.8); stood();
      c.p.jump();
      c.run(DOWN + 0.02); stood();
      c.run(1); stood();
    }
  });
  it('keep out of the steps on a run with a jump in it, but for the tip of a shoe in passing', () => {
    for (const [yaw, z] of [[UPWARD, 0.6], [DOWNWARD, 2.9]]) {
      const c = climber(spec), deep: number[] = [];
      c.on(house.stairs, 4, z, yaw);
      c.run(0.4);
      c.keys.z = 1; c.keys.run = true;
      c.run(0.1); c.p.jump();
      c.run(DOWN, () => deep.push(Math.max(...c.feet().flat().map((q) => sunk(q, c.p.floor)))));
      deep.sort((a, b) => a - b);
      expect(deep[Math.floor(deep.length * 0.8)]).toBeLessThan(0.03);
      expect(deep.at(-1)).toBeLessThan(0.1);
    }
  });
});
