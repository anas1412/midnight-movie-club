import { describe, expect, it } from 'vitest';
import { viewsFrom } from '../src/world/aquarium/optics';
import { bedAt, dice, FLAKES, NOSE, PINCH, Shoal, SPOILS, TAIL, WATER } from '../src/world/aquarium/shoal';

const swum = (seconds: number, seed: number, each: (s: Shoal) => void = () => {}, guest: { x: number; z: number } | null = null): Shoal => {
  const s = new Shoal(dice(seed));
  for (let t = 0; t < seconds * 30; t++) { s.step(1 / 30, guest); each(s); }
  return s;
};

describe('the goldfish', () => {
  it('never put a nose or a tail through the glass, the gravel or the surface', () => {
    for (const seed of [1, 2, 3]) swum(120, seed, (s) => {
      for (const f of s.fish) {
        const c = Math.cos(f.yaw) * Math.cos(f.pitch), d = -Math.sin(f.yaw) * Math.cos(f.pitch);
        for (const far of [f.long * NOSE, -f.long * TAIL]) {
          expect(Math.abs(f.x + c * far)).toBeLessThanOrEqual(WATER.half + 1e-6);
          expect(f.z + d * far).toBeGreaterThanOrEqual(WATER.back - 1e-6); expect(f.z + d * far).toBeLessThanOrEqual(WATER.glass + 1e-6);
        }
        expect(f.y).toBeGreaterThan(bedAt(f.x, f.z)); expect(f.y).toBeLessThan(WATER.top);
      }
    });
  });
  it('keep moving, each its own way', () => {
    const s = swum(5, 4), was = s.fish.map((f) => [f.x, f.y, f.z]);
    for (let t = 0; t < 900; t++) s.step(1 / 30);
    s.fish.forEach((f, i) => expect(Math.hypot(f.x - was[i][0], f.y - was[i][1], f.z - was[i][2])).toBeGreaterThan(0.005));
  });
  it('come to the glass where somebody stands', () => {
    const gap = (guest: { x: number; z: number } | null): number => {
      let sum = 0, n = 0;
      for (const seed of [1, 2, 3, 4]) swum(60, seed, (s) => { for (const f of s.fish) { sum += Math.hypot(f.x - 0.3, f.z - WATER.glass); n++; } }, guest);
      return sum / n;
    };
    expect(gap({ x: 0.3, z: 1 })).toBeLessThan(gap(null) * 0.85);
  });
  it('do not leap when the game was asleep for an hour', () => {
    const s = swum(5, 6), was = s.fish.map((f) => f.x);
    s.step(3600);
    s.fish.forEach((f, i) => expect(Math.abs(f.x - was[i])).toBeLessThan(0.15));
  });
});

describe('the food', () => {
  const served = (seed: number, times = 1): Shoal => { const s = swum(10, seed); for (let i = 0; i < times; i++) { s.sprinkle(0, 0.332); for (let t = 0; t < 40; t++) s.step(1 / 30); } return s; };
  it('floats, then sinks, and never leaves the water', () => {
    const s = new Shoal(dice(5)); s.fish.length = 0; s.sprinkle(0, 0.332);
    const seen = new Set<string>();
    for (let t = 0; t < 40 * 30; t++) {
      s.step(1 / 30);
      for (const f of s.flakes) {
        seen.add(f.state);
        if (f.state === 'air') continue;
        expect(Math.abs(f.x)).toBeLessThan(WATER.half); expect(f.z).toBeGreaterThan(WATER.back); expect(f.z).toBeLessThan(WATER.glass); expect(f.y).toBeLessThanOrEqual(WATER.top); expect(f.y).toBeGreaterThan(bedAt(f.x, f.z));
      }
    }
    expect([...seen].sort()).toEqual(['air', 'bed', 'sinking', 'top']); expect(s.flakes).toHaveLength(PINCH);
    for (let t = 0; t < (SPOILS + 30) * 30; t++) s.step(1 / 30);
    expect(s.flakes).toHaveLength(0);
  });
  it('brings the fish up to the surface, noses in the water, and they eat all of it', () => {
    for (const seed of [1, 2, 3]) {
      const s = served(seed);
      let high = 0;
      for (let t = 0; t < 30 * 30; t++) {
        s.step(1 / 30);
        for (const f of s.fish) { const nose = f.y + Math.sin(f.pitch) * f.long * NOSE; high = Math.max(high, nose); expect(nose).toBeLessThan(WATER.top + 0.001); expect(Math.abs(f.x + Math.cos(f.yaw) * Math.cos(f.pitch) * f.long * NOSE)).toBeLessThanOrEqual(WATER.half + 1e-6); }
      }
      expect(high).toBeGreaterThan(WATER.top - 0.02); expect(s.flakes).toHaveLength(0);
    }
  });
  it('is left alone once they are full, and never grows without end', () => {
    const s = served(4, 5), lots = served(4, 12);
    for (let t = 0; t < 600; t++) s.step(1 / 30);
    expect(s.flakes.length).toBeGreaterThan(10); expect(lots.flakes.length).toBeLessThanOrEqual(FLAKES);
    for (let t = 0; t < 180 * 30; t++) s.step(1 / 30);
    expect(s.flakes).toHaveLength(0); expect(s.fish.every((f) => f.mood !== 'feed')).toBe(true);
  });
});

describe('the tank', () => {
  it('is drawn once for each pane you can look through, and its reflections only up close', () => {
    expect(viewsFrom({ x: 0, z: 1.5 })).toBe(3);
    expect(viewsFrom({ x: 1.5, z: 1.5 })).toBe(4);
    expect(viewsFrom({ x: 0, z: 6 })).toBe(1);
    expect(viewsFrom({ x: 3, z: 6 })).toBe(2);
  });
});
