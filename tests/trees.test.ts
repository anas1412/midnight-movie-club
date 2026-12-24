import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bareTree } from '../src/world/street/trees';

describe('a tree by the house', () => {
  it.each([4, 9, 23])('is cut back from it and still a tree (%i)', (seed) => {
    const cut = (p: Vector3): boolean => p.x < -1.5, whole = bareTree(seed, 9), tree = bareTree(seed, 9, cut), at = tree.getAttribute('position');
    whole.computeBoundingBox();
    expect(whole.boundingBox!.min.x).toBeLessThan(-1.8);
    for (let i = 0; i < at.count; i++) expect(at.getX(i)).toBeGreaterThan(-1.6);
    expect(at.count).toBeGreaterThan(whole.getAttribute('position').count * 0.25);
  });
});
