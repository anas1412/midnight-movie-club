import { clamp, smoothstep } from '../core/math';

export interface Point { x: number; z: number; y?: number }

export function pathLength(path: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < path.length; i++) n += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return n;
}

export function along(path: readonly Point[], distance: number): { x: number; y: number; z: number; yaw: number; done: boolean } {
  let left = Math.max(0, distance);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], leg = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    if (left <= leg || i === path.length - 1) {
      const t = leg > 0 ? Math.min(1, left / leg) : 1;
      const ya = a.y ?? 0, yb = b.y ?? 0;
      return { x: a.x + (b.x - a.x) * t, y: ya + (yb - ya) * t, z: a.z + (b.z - a.z) * t, yaw, done: i === path.length - 1 && left >= leg };
    }
    left -= leg;
  }
  const end = path[path.length - 1];
  return { x: end.x, y: end.y ?? 0, z: end.z, yaw: 0, done: true };
}

export function wayIn(from: Point, to: Point, inner: number): Point[] {
  return [from, { x: 0, z: inner + 0.9 }, { x: 0, z: inner - 0.85 }, to];
}

export function wayOut(from: Point, to: Point, inner: number): Point[] {
  return [from, { x: 0, z: inner - 0.6 }, { x: 0, z: inner + 0.9 }, to];
}

export function atDoor(x: number, z: number, inner: number): boolean {
  return Math.abs(x) < 0.85 && z > inner - 0.9 && z < inner + 1.2;
}

const SLOWING = 2.6, CREEP = 0.08;
export function paceTo(left: number, pace: number): number {
  return Math.min(pace, CREEP + left * SLOWING);
}

export function clearOfLeaf(x: number, inner: number, hinge: number, reach: number): number {
  return inner - Math.sqrt(Math.max(0, reach * reach - (x - hinge) ** 2));
}

const FOLLOWS_BY = 3.4;
export function followsGuest(t: number): number {
  const u = clamp(t / FOLLOWS_BY, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

const INTO_EYES = 2.4;
export function intoEyes(left: number): number {
  return 1 - smoothstep(0, INTO_EYES, left);
}
