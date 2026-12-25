import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAST } from '../src/characters/cast';
import { Animator } from '../src/characters/animator';
import { Rig } from '../src/characters/rig';
import { Engine } from '../src/core/engine';

afterEach(() => vi.unstubAllGlobals());

/** Runs the game's own loop through frames a browser gives these times, in milliseconds. */
function run(times: number[], frame: (dt: number) => void): void {
  let next: ((now: number) => void) | null = null;
  vi.stubGlobal('performance', { now: () => times[0] });
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => { next = f; return 0; });
  const engine = new Engine(frame);
  engine.start();
  for (const t of times) next!(t);
  engine.stop();
}

describe('a clock that steps back', () => {
  const every = (n: number, back: number): number[] => { let t = 1e6; return Array.from({ length: 3000 }, (_, i) => (t += i % n === n - 1 ? -back : 16.7)); };
  const once = (back: number): number[] => { let t = 1e6; return Array.from({ length: 600 }, (_, i) => (t += i === 200 ? -back : 16.7)); };

  it.each([['once, by over a minute', once(78_000)], ['once, by an hour', once(3_600_000)], ['again and again, a little', every(4, 500)]])('%s: every bone of every guest is still somewhere', (_, times) => {
    for (const make of CAST) {
      const spec = make(), rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} });
      let least = Infinity;
      run(times, (dt) => { least = Math.min(least, dt); a.update(dt, { speed: 1.15, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0, jump: null }); });
      expect(least).toBeGreaterThanOrEqual(0);
      const lost = spec.bones.filter(({ name }) => { const { quaternion: q, position: p } = rig.bone(name); return ![q.x, q.y, q.z, q.w, p.x, p.y, p.z].every(Number.isFinite); });
      expect(lost.map((b) => b.name)).toEqual([]);
    }
  });
});
