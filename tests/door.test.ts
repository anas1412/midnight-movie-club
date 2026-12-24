import { Box3, Mesh, MeshStandardMaterial, Vector3, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import type { Materials } from '../src/render/materials/library';
import { DOOR, DOORWAY } from '../src/world/layout';
import { frontDoor } from '../src/world/props/fixtures';

const plain = new MeshStandardMaterial(), wood = new Map<number, Material>();
const mats = { brass: plain, wood: (c: number) => { if (!wood.has(c)) wood.set(c, new MeshStandardMaterial()); return wood.get(c)!; } } as unknown as Materials;

describe('the front door', () => {
  const door = frontDoor(mats);
  door.object.updateMatrixWorld(true);
  const leaf = door.outside.parent!, still = door.object.children.filter((o) => o !== leaf) as Mesh[];

  it('shuts against its stops without running into them, and clears the sill', () => {
    const face = -0.0125 - 0.045, p = new Vector3();
    let stops = 0;
    for (const m of still) {
      const at = m.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld);
        // The stops' corners are at the head of the opening; the sill's are at its foot.
        if (Math.abs(p.x) > DOOR.w / 2 - 0.001 || p.y < 0.0205 || p.y > DOOR.h + 1e-4) continue;
        // Whatever of the frame stands in the opening is the stops: on the street side of the leaf, close to it and to the jambs.
        expect(p.z).toBeLessThanOrEqual(face + 1e-6);
        expect(p.z).toBeGreaterThan(face - 0.02);
        stops++;
      }
    }
    expect(stops).toBeGreaterThan(0);
    // Nor does anything of the leaf stand out where the stops are, all round its edge.
    leaf.traverse((o) => {
      const at = (o as Mesh).geometry?.getAttribute('position');
      for (let i = 0; at && i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(p.x) > DOOR.w / 2 - 0.014 && Math.abs(p.x) < DOOR.w / 2 - 0.0025 && Math.abs(p.y - 1.04) > 0.1) expect(p.z).toBeGreaterThanOrEqual(face - 1e-6);
      }
    });
    const box = new Box3().setFromObject(leaf);
    expect(box.min.y).toBeGreaterThan(0.02);
    expect(box.max.x - box.min.x).toBeLessThan(DOOR.w + 0.01);
  });

  it('is lined through the whole wall', () => {
    const box = new Box3();
    for (const m of still) box.expandByObject(m);
    expect(box.min.z).toBeCloseTo(-DOORWAY.depth, 3);
  });
});
