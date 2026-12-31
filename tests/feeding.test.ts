import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { radiusOf } from '../src/characters/gesture';
import { PullingHands } from '../src/characters/hands';
import { Holder, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { isMessage } from '../src/net/protocol';
import { Appetite, AT, Feeding, handleAt, pulledAt, standAt } from '../src/play/feeding';
import type { Player } from '../src/player/controller';

const guest = (): Player => ({ ...standAt(0.25), present: true, floor: 0, seat: null, underWay: false, hands: null, character: { radius: 0.25 } }) as unknown as Player;
const tank = () => {
  const seen = { pulled: [] as number[], fed: 0, heard: [] as string[] }, me = guest();
  const feeding = new Feeding({ pull: (k: number) => seen.pulled.push(k), sprinkle: () => { seen.fed++; } } as never, { noise: (kind: string) => seen.heard.push(kind) } as never, () => me);
  return { seen, me, feeding, run: (s: number) => { for (let t = 0; t < s - 1e-6; t += 1 / 60) feeding.update(1 / 60); } };
};

describe('feeding the fish', () => {
  it('pulls the chain once, drops food once, and lets go', () => {
    const { seen, me, feeding, run } = tank();
    feeding.start(me); expect(feeding.mine).toBe(true); expect(feeding.free).toBe(false);
    run(AT.down + 0.05); expect(me.hands).not.toBeNull(); expect(Math.max(...seen.pulled)).toBeGreaterThan(0.98); expect(seen.fed).toBe(1); expect(seen.heard).toEqual(['chain', 'flakes']);
    run(AT.end); expect(feeding.mine).toBe(false); expect(feeding.free).toBe(true); expect(me.hands).toBeNull(); expect(seen.pulled.at(-1)).toBe(0); expect(seen.fed).toBe(1);
  });
  it('waits until they stand at the chain, but not for ever', () => {
    const { seen, me, feeding, run } = tank();
    Object.assign(me, { underWay: true }); feeding.start(me); run(1); expect(seen.fed).toBe(0);
    Object.assign(me, { underWay: false }); run(AT.end + 0.1); expect(seen.fed).toBe(1);
    Object.assign(me, { underWay: true }); feeding.start(me); run(5); expect(seen.fed).toBe(2); expect(feeding.free).toBe(true);
  });
  it('lets the chain go when they leave the room, and shows the hands of whoever pulls', () => {
    const { seen, me, feeding, run } = tank(), other = guest();
    feeding.start(other); run(AT.down); expect(other.hands).not.toBeNull(); expect(me.hands).toBeNull(); expect(feeding.mine).toBe(false);
    Object.assign(other, { present: false }); run(0.1); expect(other.hands).toBeNull(); expect(feeding.free).toBe(true); expect(seen.pulled.at(-1)).toBe(0);
  });
  it('gives up on a host who never answers', () => { const { feeding, run } = tank(); feeding.ask(); expect(feeding.mine).toBe(true); run(2); expect(feeding.mine).toBe(false); });
  it('stops when the fish have had enough, and starts again when they are hungry', () => {
    const a = new Appetite();
    for (let i = 0; i < Appetite.MOST; i++) { expect(a.may).toBe(true); a.feed(); }
    expect(a.may).toBe(false); a.tick(Appetite.RECOVERS - 1); expect(a.may).toBe(false); a.tick(1.1); expect(a.may).toBe(true); a.feed(); expect(a.may).toBe(false);
  });
  it('is asked for and told in messages that name the guest', () => {
    expect(isMessage({ t: 'feed' })).toBe(true); expect(isMessage({ t: 'fed', by: 2 })).toBe(true);
    for (const by of [-1, 1.5, '1', undefined]) expect(isMessage({ t: 'fed', by }), String(by)).toBe(false);
  });
});

describe.each(CAST.map((make) => [make().name, make] as const))('the %s at the aquarium', (_name, make) => {
  const pull = (hold: Hold | null): { gap: number; left: Vector3 } => {
    const spec = make(), rig = new Rig(spec.bones), group = new Group(), still = new Proxy({}, { get: () => () => 0 }) as Face, holder = new Holder(spec, rig, group, null as never), to = standAt(radiusOf(rig));
    (holder as unknown as { carry(): void }).carry = () => {};
    group.add(rig.root); group.position.set(to.x, 0, to.z); group.rotation.y = to.yaw;
    const a = new Animator(rig, spec, still, null, 0, holder), rest = new Vector3(to.x, 0.75, to.z), h = new PullingHands(to.yaw, [rest, rest], true), at = new Vector3();
    for (let t = 0; t < AT.down; t += 1 / 60) { h.update(1 / 60, handleAt(at, pulledAt(t)), true); a.update(1 / 60, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, talking: 0, hands: h, hold } as never); }
    group.updateMatrixWorld(true);
    const palm = (s: 'L' | 'R'): Vector3 => rig.bone(`hand${s}`).localToWorld(rig.rest(`handGrip${s}`).clone().sub(rig.rest(`hand${s}`)));
    return { gap: palm('R').distanceTo(at), left: palm('L') };
  };
  it('reaches the handle of the chain, and leaves the other hand alone', () => {
    const { gap, left } = pull(null);
    expect(gap).toBeLessThan(0.07); expect(left.y).toBeLessThan(handleAt(new Vector3(), 1).y);
    expect(pull({ what: 'glass', which: 0, left: 1, sip: null, toast: null }).gap).toBeLessThan(0.07);
  });
});
