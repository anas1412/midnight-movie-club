import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cropAround, cropProjection } from '../src/render/crop';

const pane = (x: number, z: number): Vector3[] => [[-0.28, 0.47], [0.28, 0.47], [0.28, 1.94], [-0.28, 1.94]].map(([a, y]) => new Vector3(x + a, y, z));
const eye = (): PerspectiveCamera => { const c = new PerspectiveCamera(50, 16 / 9, 0.05, 60); c.position.set(0, 1.5, 0); c.updateMatrixWorld(); return c; };
const fresh = () => ({ x: 0, y: 0, w: 1, h: 1 });

describe('the part of the picture a mirror covers', () => {
  it.each([[0, -4], [1.2, -3], [-2.2, -3], [0.3, -0.6]])('holds all of the glass that shows, at %f, %f', (x, z) => {
    const camera = eye(), glass = pane(x, z), crop = cropAround(glass, camera, fresh());
    const cropped = camera.clone();
    cropProjection(cropped.projectionMatrix, crop);
    for (const corner of glass) {
      const p = corner.clone().project(camera), sx = (p.x + 1) / 2, sy = (1 - p.y) / 2;
      const q = corner.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(cropped.projectionMatrix);
      // The same point, found through the crop and through the whole picture.
      expect((q.x + 1) / 2).toBeCloseTo((sx - crop.x) / crop.w, 5);
      expect((1 - q.y) / 2).toBeCloseTo((sy - crop.y) / crop.h, 5);
      if (sx > 0 && sx < 1) { expect(sx).toBeGreaterThanOrEqual(crop.x); expect(sx).toBeLessThanOrEqual(crop.x + crop.w); }
      if (sy > 0 && sy < 1) { expect(sy).toBeGreaterThanOrEqual(crop.y); expect(sy).toBeLessThanOrEqual(crop.y + crop.h); }
    }
  });
  it('is small from across the room, and stays inside the picture', () => {
    const crop = cropAround(pane(0, -4), eye(), fresh());
    expect(crop.w * crop.h).toBeLessThan(0.15);
    for (const c of [crop, cropAround(pane(1.9, -2.4), eye(), fresh())]) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x + c.w).toBeLessThanOrEqual(1); expect(c.y + c.h).toBeLessThanOrEqual(1); }
  });
  it('cuts off a pane that runs past the camera, and is everything when there is no pane in it', () => {
    const beside = [new Vector3(0.3, 0.5, 1), new Vector3(0.3, 0.5, -2), new Vector3(0.3, 2, -2), new Vector3(0.3, 2, 1)];
    const crop = cropAround(beside, eye(), fresh());
    expect(crop.x + crop.w).toBeCloseTo(1); expect(crop.w).toBeLessThan(0.6);
    expect(cropAround(pane(0, 5), eye(), fresh())).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});
