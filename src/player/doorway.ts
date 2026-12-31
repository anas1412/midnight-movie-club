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

const BENDS = 0.45, BITS = 10;
export function rounded(path: readonly Point[], most = BENDS): Point[] {
  return path.flatMap((p, i) => {
    const a = path[i - 1], b = path[i + 1];
    if (!a || !b) return [p];
    const back = Math.hypot(a.x - p.x, a.z - p.z), on = Math.hypot(b.x - p.x, b.z - p.z), cut = Math.min(most, back / 2, on / 2);
    if (cut < 0.02) return [p];
    const from = { x: p.x + ((a.x - p.x) / back) * cut, z: p.z + ((a.z - p.z) / back) * cut }, to = { x: p.x + ((b.x - p.x) / on) * cut, z: p.z + ((b.z - p.z) / on) * cut };
    return Array.from({ length: BITS + 1 }, (_, n) => {
      const t = n / BITS, u = 1 - t;
      return { x: u * u * from.x + 2 * u * t * p.x + t * t * to.x, z: u * u * from.z + 2 * u * t * p.z + t * t * to.z };
    });
  });
}

export function wayIn(from: Point, to: Point, inner: number): Point[] {
  return rounded([from, { x: 0, z: inner + 0.9 }, { x: 0, z: inner - 0.85 }, to]);
}

export interface Leaf { x: number; z: number; w: number }
const ELBOW_ROOM = 0.06, ASIDE = 0.2;

export function wayOut(from: Point, to: Point, r: number, leaf: Leaf): { path: Point[]; waits: number } {
  const need = leaf.w + r + ELBOW_ROOM, free = from.x > ASIDE - 0.4 && Math.hypot(from.x - leaf.x, from.z - leaf.z) >= need;
  const wait = free ? from : { x: ASIDE, z: leaf.z - Math.sqrt(need * need - (ASIDE - leaf.x) ** 2) };
  const waits = Math.hypot(wait.x - from.x, wait.z - from.z);
  return { path: [...(waits > 0 ? [from] : []), ...rounded([wait, { x: 0, z: leaf.z - 0.25 }, { x: 0, z: leaf.z + 0.9 }, to])], waits };
}

export function opensAfter(from: Point, waits: number): number {
  return from.x < -0.15 ? Math.max(0, waits - 0.3) : 0;
}

export function leafTouches(p: Point, r: number, angle: number, leaf: Leaf): boolean {
  const dx = Math.cos(angle), dz = -Math.sin(angle), on = clamp((p.x - leaf.x) * dx + (p.z - leaf.z) * dz, 0, leaf.w);
  return Math.hypot(p.x - leaf.x - dx * on, p.z - leaf.z - dz * on) < r;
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

export function gently(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

const FOLLOWS_BY = 3.4;
export const followsGuest = (t: number): number => gently(t / FOLLOWS_BY);

export function glide(from: number, speed: number, to: number, u: number): number {
  const v = u * u, w = v * u;
  return from * (2 * w - 3 * v + 1) + speed * (w - 2 * v + u) + to * (3 * v - 2 * w);
}

const INTO_EYES = 2.4;
export function intoEyes(left: number): number {
  return 1 - smoothstep(0, INTO_EYES, left);
}
