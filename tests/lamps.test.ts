import { describe, expect, it } from 'vitest';
import { LAMPS, SHADE } from '../src/world/games';
import { inRoom, JACK } from '../src/world/props/jack-table';

const gaps = (shades: { x: number; z: number }[]): number[] => shades.slice(1).map((s, i) => Math.hypot(s.x - shades[i].x, s.z - shades[i].z) - SHADE.r * 2);
const over = (name: string): (typeof LAMPS)[number] => LAMPS.find((l) => l.over === name)!;

describe('the green lamps of the games room', () => {
  it('leave a clear gap between one shade and the next', () => { for (const l of LAMPS) for (const gap of gaps(l.shades)) expect(gap, l.over).toBeGreaterThan(0.2); });
  it('have the same gaps over blackjack as over roulette', () => {
    const jack = gaps(over('blackjack').shades), wheel = gaps(over('roulette').shades);
    expect(jack).toHaveLength(2);
    jack.forEach((gap, i) => expect(gap).toBeCloseTo(wheel[i], 6));
  });
  it('hang over the blackjack table, not over the heads of the guests around it', () => {
    const middle = inRoom({ x: 0, z: 0 });
    for (const s of over('blackjack').shades) expect(Math.hypot(s.x - middle.x, s.z - middle.z)).toBeLessThan(JACK.r - 0.1);
  });
});
