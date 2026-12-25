import { describe, expect, it } from 'vitest';
import { affordable, BUDGET, middle, sharpness } from '../src/render/sharpness';

describe('how finely the house is drawn', () => {
  it('is as finely as the screen shows it, where the graphics card keeps up', () => {
    expect(sharpness(1536, 864, 1.25, affordable(1920 * 1080, 6.8))).toBe(1.25);
    expect(sharpness(1920, 1080, 1, Infinity)).toBe(1);
  });
  it('is coarser on a slow card, to fit the time there is, but never coarser than one pixel for each of the browser\'s', () => {
    const r = sharpness(1440, 900, 2, affordable(2880 * 1800, 2 * BUDGET));
    expect(r).toBeCloseTo(Math.SQRT2, 5);
    expect(sharpness(1440, 900, 2, affordable(2880 * 1800, 100))).toBe(1);
    // Not tried yet, or it cannot be timed.
    expect(sharpness(1440, 900, 2, 0)).toBe(1);
  });
  it('comes down when the window grows past what the card can do', () => {
    const afford = 1920 * 1080;
    expect(sharpness(960, 540, 2, afford)).toBe(2);
    expect(sharpness(1920, 1080, 2, afford)).toBe(1);
  });
  it('stays sane on phones, and zoomed out', () => {
    expect(sharpness(400, 800, 3.5, Infinity)).toBe(2);
    expect(sharpness(3000, 2000, 0.5, Infinity)).toBe(1);
  });
  it('goes by the middle picture, not the slowest', () => { expect(middle([7, 90, 6, 7, 8])).toBe(7); });
});
