import { beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { RoomClock } from '../src/net/clock';
import { readLink, startIn } from '../src/show/clip';
import { Follower, type Want } from '../src/show/follow';
import type { Player, PlayerState } from '../src/show/player';
import { boxFor, heightsOf } from '../src/show/player';
import { planeTransform } from '../src/show/stage';
import { clockFace } from '../src/ui/strip';

/** A player that takes `slow` milliseconds to come up after a start or a jump, and runs `drift` too fast. */
class Pretend {
  at = 0; rate = 1; skips = true; silent = false; playing = false; busy = 0; slow = 400; drift = 0; deaf = 0; stuck = false;
  seeks: number[] = []; rates: number[] = []; reloads = 0;
  get state(): PlayerState { return this.busy > 0 || this.stuck ? 'loading' : this.playing ? 'playing' : 'paused'; }
  position(): number { return this.at; }
  play(): void { this.playing = true; }
  pause(): void { this.playing = false; }
  seek(at: number): void { this.seeks.push(at); if (this.deaf-- > 0) { this.stuck = true; return; } this.stuck = false; this.at = at; this.busy = this.slow; }
  reload(at: number): void { this.reloads++; this.stuck = false; this.at = at; this.busy = this.slow; }
  setRate(r: number): void { this.rate = r; this.rates.push(r); }
  hush(on: boolean): void { this.silent = on; }
  run(ms: number): void { if (this.stuck) return; const ran = Math.max(0, ms - this.busy); this.busy = Math.max(0, this.busy - ms); if (this.playing) this.at += (ran / 1000) * this.rate * (1 + this.drift); }
}
let p: Pretend, f: Follower, cues: string[], now: number, want: Want;
beforeEach(() => { p = new Pretend(); p.busy = 800; cues = []; now = 0; want = { at: 0, running: false, rate: 1, live: false, mark: 1 }; f = new Follower(p as unknown as Player, (m, ok) => cues.push(`${m} ${ok}`)); });
const go = (ms: number): void => { for (let t = 0; t < ms; t += 200) { f.tick(now, want); p.run(200); now += 200; if (want.running) want = { ...want, at: want.at + 0.2 * want.rate }; } };
const off = (): number => want.at - p.at;

describe('keeping a player with the room', () => {
  it('brings the picture up in silence, says so, and stands still until everyone sets off', () => {
    f.tick(now, want); expect(p.silent).toBe(true);
    go(2000);
    expect(cues).toEqual(['1 true']); expect(p.state).toBe('paused'); expect(p.silent).toBe(false);
    want = { ...want, running: true }; go(10000);
    expect(Math.abs(off())).toBeLessThan(0.2); expect(p.seeks).toEqual([]);
  });
  it('makes up a small lag by speed alone, then runs at the film\'s own', () => {
    want.running = true; go(20000); p.rates = [];
    p.at -= 1; p.seeks = []; go(20000);
    expect(p.seeks).toEqual([]); expect(Math.abs(off())).toBeLessThan(0.2);
    expect(Math.max(...p.rates)).toBeLessThanOrEqual(1.1); expect(p.rates.at(-1)).toBe(1);
  });
  it('jumps when far away, and learns how long a jump takes', () => {
    want.running = true; p.slow = 900; go(6000);
    p.at += 60; go(5000); p.at -= 60; p.seeks = []; go(4000);
    expect(p.seeks).toHaveLength(1); expect(Math.abs(off())).toBeLessThan(0.45);
  });
  it('holds a player that runs fast to the room\'s time', () => {
    want.running = true; p.drift = 0.02; go(60000);
    expect(Math.abs(off())).toBeLessThan(0.35);
  });
  it('asks again when a picture does not come, and in the end starts the player over', () => {
    go(2000); p.deaf = 2; want = { ...want, mark: 2, at: 60 }; go(6000);
    expect(p.seeks.length).toBeGreaterThan(1);
    p.deaf = 50; want = { ...want, mark: 3, at: 90 }; go(16000);
    expect(p.reloads).toBe(1); expect(cues.at(-1)).toBe('3 true');
  });
  it('tells the room when its picture stops to load, and when it is back', () => {
    want.running = true; go(4000); cues.length = 0;
    p.busy = 3000; go(2600); expect(cues).toEqual(['1 false']);
    want.running = false; go(2000); expect(cues).toEqual(['1 false', '1 true']);
  });
  it('shows the picture the others stopped on', () => {
    want.running = true; go(20000); want = { ...want, running: false }; go(600);
    want.at = p.at - 3; go(3000); expect(p.at).toBeCloseTo(want.at, 1); expect(p.seeks.length).toBe(1);
  });
  it('never sends a live stream anywhere, not even one that is slow to come', () => { want = { ...want, live: true }; p.stuck = true; go(24000); expect(p.seeks).toEqual([]); p.stuck = false; go(3000); expect(cues).toEqual(['1 true']); });
  it('lets a live stream run', () => { want = { ...want, running: true, live: true, at: 7902232 }; go(9000); expect(p.seeks).toEqual([]); expect(cues).toEqual(['1 true']); });
});

it('reads the host\'s clock from the quickest answer', () => {
  const c = new RoomClock();
  // The host is 5000 ahead. The slow answers were held up on one leg only.
  c.answer(0, 5010, 20); c.answer(1000, 6700, 1720); c.answer(2000, 7010, 2900);
  expect(c.offset).toBeCloseTo(5000);
  expect(c.reset()).toBeCloseTo(5000); expect(c.offset).toBe(0);
});

describe('reading a link', () => {
  const read = (s: string): unknown => { const r = readLink(s, 'x'); return 'why' in r ? r.why : [r.clip.kind, r.clip.ref, r.clip.from]; };
  it('knows YouTube in all its forms, and where in the video it points', () => {
    for (const s of ['https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'youtu.be/aqz-KE-bpKQ', ' https://m.youtube.com/shorts/aqz-KE-bpKQ ']) expect(read(s)).toEqual(['youtube', 'aqz-KE-bpKQ', 0]);
    expect(read('https://youtu.be/aqz-KE-bpKQ?t=1m30s')).toEqual(['youtube', 'aqz-KE-bpKQ', 90]);
    expect([startIn('1h2m3s'), startIn('45'), startIn('soon')]).toEqual([3723, 45, 0]);
  });
  it('takes a safe link to a file, named after it, and turns away the rest', () => {
    const r = readLink('https://example.com/films/The_Night%20Watch.mp4', 'x');
    expect('clip' in r && r.clip.title).toBe('The Night Watch');
    for (const s of ['', 'http://example.com/a.mp4', 'javascript:alert(1)', 'https://www.youtube.com/@TED', 'hello there']) expect(typeof read(s)).toBe('string');
  });
});

it('offers only the heights a video comes in', () => {
  expect(heightsOf(['hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny', 'auto'])).toEqual([1080, 720, 480]);
  expect(heightsOf(['large', 'medium', 'small', 'tiny', 'auto'])).toEqual([480]);
  expect(heightsOf(['medium', 'small', 'tiny', 'auto', 7])).toEqual([]);
  // The same number of the screen's own pixels, however it is scaled, and never lower than YouTube allows.
  expect([boxFor(1080, 1), boxFor(1080, 1.25), boxFor(480, 2), boxFor(480, 3)]).toEqual([{ w: 1920, h: 1080 }, { w: 1536, h: 864 }, { w: 400, h: 225 }, { w: 356, h: 200 }]);
});

it('tells the time as a clock does', () => { expect([clockFace(0), clockFace(249.9), clockFace(3729)]).toEqual(['0:00', '4:09', '1:02:09']); });

describe('laying the picture on the screen', () => {
  const corners = [[-2, 3, -4], [2, 3, -4], [2, 1, -4], [-2, 1, -4]].map(([x, y, z]) => new Vector3(x, y, z));
  const put = (m: number[], x: number, y: number): number[] => { const w = m[3] * x + m[7] * y + m[15]; return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w, w]; };
  it('puts each corner where the camera sees it, and keeps the picture with a corner behind the camera', () => {
    const cam = new PerspectiveCamera(60, 16 / 9, 0.1, 100);
    for (const from of [[0, 2, 1], [1.5, 1.6, -3.4]]) {
      cam.position.set(from[0], from[1], from[2]); cam.rotation.set(0, from[0] ? 1.1 : 0, 0); cam.updateMatrixWorld();
      const m = planeTransform(1920, 1080, corners, cam, 1600, 900);
      [[0, 0], [1920, 0], [1920, 1080], [0, 1080]].forEach(([x, y], i) => {
        const seen = corners[i].clone().applyMatrix4(cam.matrixWorldInverse), [px, py, w] = put(m, x, y);
        expect(w).toBeCloseTo(-seen.z, 5);
        if (w <= 0) return;
        const s = corners[i].clone().project(cam);
        expect(px).toBeCloseTo((s.x / 2 + 0.5) * 1600, 3); expect(py).toBeCloseTo((0.5 - s.y / 2) * 900, 3);
      });
    }
  });
});
