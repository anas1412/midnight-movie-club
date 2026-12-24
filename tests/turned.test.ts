import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { turned } from '../src/render/geometry';

/** The volume its faces enclose: below nothing when they face inward. */
function volume(profile: [number, number][]): number {
  const g = turned(profile, 32), at = g.getAttribute('position'), index = g.getIndex()!;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let v = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(at, index.getX(i)); b.fromBufferAttribute(at, index.getX(i + 1)); c.fromBufferAttribute(at, index.getX(i + 2));
    v += a.dot(b.cross(c)) / 6;
  }
  return v;
}

describe('a turned solid', () => {
  const tray: [number, number][] = [[0, 0.004], [0.13, 0.004], [0.14, 0.012], [0.146, 0.012], [0.138, 0], [0, 0]];

  it('faces out whichever way round it was drawn', () => {
    expect(volume(tray)).toBeGreaterThan(0);
    expect(volume([...tray].reverse())).toBeCloseTo(volume(tray), 9);
  });

  it('leaves an open shape as it was drawn: a shade is lined by its own profile, facing in', () => {
    const up: [number, number][] = [[0.2, 0], [0.1, 0.1]], normal = (p: [number, number][]) => turned(p, 8).getAttribute('normal').getZ(0);
    expect(Math.sign(normal(up))).toBe(-Math.sign(normal([...up].reverse())));
  });
});
