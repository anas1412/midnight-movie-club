import { Matrix4, Vector4, type Camera, type Vector3 } from 'three';

export interface Crop { x: number; y: number; w: number; h: number }

const STEP = 1 / 8;

const seen = new Matrix4();

export function cropAround(corners: readonly Vector3[], camera: Camera, out: Crop): Crop {
  seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const at = corners.map((c) => new Vector4(c.x, c.y, c.z, 1).applyMatrix4(seen));
  let left = 1, right = 0, top = 1, bottom = 0;
  const reach = (p: Vector4): void => {
    const x = Math.min(1, Math.max(0, (p.x / p.w + 1) / 2)), y = Math.min(1, Math.max(0, (1 - p.y / p.w) / 2));
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  };
  const NEAR = 1e-3;
  at.forEach((p, i) => {
    const q = at[(i + 1) % at.length];
    if (p.w > NEAR) reach(p);
    if (p.w > NEAR !== q.w > NEAR) reach(p.clone().lerp(q, (NEAR - p.w) / (q.w - p.w)));
  });
  if (right <= left || bottom <= top) return Object.assign(out, { x: 0, y: 0, w: 1, h: 1 });
  const side = (from: number, to: number): [number, number] => {
    const size = Math.min(1, Math.ceil((to - from + 0.01) / STEP) * STEP);
    return [Math.min(1 - size, Math.max(0, (from + to - size) / 2)), size];
  };
  [out.x, out.w] = side(left, right);
  [out.y, out.h] = side(top, bottom);
  return out;
}

export function cropProjection(projection: Matrix4, crop: Crop): Matrix4 {
  const e = projection.elements, cx = 2 * (crop.x + crop.w / 2) - 1, cy = 1 - 2 * (crop.y + crop.h / 2);
  for (let c = 0; c < 16; c += 4) {
    e[c] = (e[c] - cx * e[c + 3]) / crop.w;
    e[c + 1] = (e[c + 1] - cy * e[c + 3]) / crop.h;
  }
  return projection;
}
