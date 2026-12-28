export interface Box {
  minX: number; maxX: number;
  minZ: number; maxZ: number;
  height: number;
  wall?: boolean;
  turn?: Turn;
}
export interface Turn { x: number; z: number; hw: number; hd: number; c: number; s: number }

function local(t: Turn, x: number, z: number, out: { x: number; z: number }): void {
  const dx = x - t.x, dz = z - t.z;
  out.x = dx * t.c - dz * t.s; out.z = dx * t.s + dz * t.c;
}
const inBox = { x: 0, z: 0 }, dirIn = { x: 0, z: 0 };

export interface Bounds { halfWidth: number; halfDepth: number; height: number; x?: number; z?: number; floor?: number }

export function boxAt(x: number, z: number, w: number, d: number, height: number, yaw = 0): Box {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
  const box: Box = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, height };
  if (Math.min(c, s) > 1e-3) box.turn = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw) };
  return box;
}

export function backed(b: Box, x: number, z: number): Box {
  if (!b.wall) return b;
  const FAR = 2, out = { ...b };
  if (z >= b.maxZ) out.minZ -= FAR; else if (z <= b.minZ) out.maxZ += FAR;
  if (x >= b.maxX) out.minX -= FAR; else if (x <= b.minX) out.maxX += FAR;
  return out;
}

function corners(b: Box): [number, number][] {
  const t = b.turn;
  if (!t) return [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [t.x + i * t.hw * t.c + j * t.hd * t.s, t.z - i * t.hw * t.s + j * t.hd * t.c]);
}
function parted(a: Box, b: Box): boolean {
  const c = a.turn?.c ?? 1, s = a.turn?.s ?? 0, p = corners(a), q = corners(b);
  return [[c, -s], [s, c]].some(([x, z]) => {
    const along = (list: [number, number][]): number[] => list.map(([u, v]) => u * x + v * z), m = along(p), n = along(q);
    return Math.max(...m) <= Math.min(...n) || Math.max(...n) <= Math.min(...m);
  });
}

export function overlaps(boxes: readonly Box[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (!parted(a, b) && !parted(b, a)) out.push([i, j]);
  }
  return out;
}

export function pushApart(p: { x: number; z: number }, r: number, others: readonly { x: number; z: number; r: number }[]): void {
  for (const o of others) {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = r + o.r;
    if (d >= min) continue;
    if (d < 1e-5) { p.x = o.x + min; continue; }
    p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min;
  }
}

export const PANELLING = 0.06;

export function pushOut(p: { x: number; z: number }, r: number, boxes: readonly Box[], bounds: Bounds): void {
  const cx = bounds.x ?? 0, cz = bounds.z ?? 0, w = r + PANELLING;
  p.x = Math.max(cx - bounds.halfWidth + w, Math.min(cx + bounds.halfWidth - w, p.x));
  p.z = Math.max(cz - bounds.halfDepth + w, Math.min(cz + bounds.halfDepth - w, p.z));
  for (const b of boxes) {
    if (p.x <= b.minX - r || p.x >= b.maxX + r || p.z <= b.minZ - r || p.z >= b.maxZ + r) continue;
    const t = b.turn;
    if (t) {
      local(t, p.x, p.z, inBox);
      const ax = t.hw + r, az = t.hd + r;
      if (Math.abs(inBox.x) >= ax || Math.abs(inBox.z) >= az) continue;
      if (ax - Math.abs(inBox.x) < az - Math.abs(inBox.z)) inBox.x = Math.sign(inBox.x || 1) * ax;
      else inBox.z = Math.sign(inBox.z || 1) * az;
      p.x = t.x + inBox.x * t.c + inBox.z * t.s;
      p.z = t.z - inBox.x * t.s + inBox.z * t.c;
      continue;
    }
    const left = p.x - (b.minX - r), right = b.maxX + r - p.x;
    const near = p.z - (b.minZ - r), far = b.maxZ + r - p.z;
    const m = Math.min(left, right, near, far);
    if (m === left) p.x = b.minX - r;
    else if (m === right) p.x = b.maxX + r;
    else if (m === near) p.z = b.minZ - r;
    else p.z = b.maxZ + r;
  }
}

export function castArm(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  maxDist: number,
  boxes: readonly Box[],
  bounds: Bounds,
  margin = 0.2,
): number {
  let reach = maxDist;
  const limit = (o: number, d: number, lo: number, hi: number): void => {
    if (d > 1e-6) reach = Math.min(reach, (hi - o) / d);
    else if (d < -1e-6) reach = Math.min(reach, (lo - o) / d);
  };
  const cx = bounds.x ?? 0, cz = bounds.z ?? 0, floor = bounds.floor ?? 0;
  limit(origin.x, dir.x, cx - bounds.halfWidth + margin, cx + bounds.halfWidth - margin);
  limit(origin.z, dir.z, cz - bounds.halfDepth + margin, cz + bounds.halfDepth - margin);
  limit(origin.y, dir.y, floor + margin, floor + bounds.height - margin);

  for (const b of boxes) {
    let tMin = 0, tMax = reach, hit = true;
    const slab = (o: number, d: number, lo: number, hi: number): void => {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) hit = false; return; }
      let t1 = (lo - o) / d, t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1); tMax = Math.min(tMax, t2);
      if (tMin > tMax) hit = false;
    };
    if (b.turn) {
      const t = b.turn;
      local(t, origin.x, origin.z, inBox);
      dirIn.x = dir.x * t.c - dir.z * t.s; dirIn.z = dir.x * t.s + dir.z * t.c;
      slab(inBox.x, dirIn.x, -t.hw - margin, t.hw + margin);
      if (hit) slab(inBox.z, dirIn.z, -t.hd - margin, t.hd + margin);
    } else {
      slab(origin.x, dir.x, b.minX - margin, b.maxX + margin);
      if (hit) slab(origin.z, dir.z, b.minZ - margin, b.maxZ + margin);
    }
    if (hit) slab(origin.y, dir.y, floor - 1, floor + b.height + margin);
    if (hit && tMin > 0) reach = Math.min(reach, tMin);
  }
  return Math.max(0, reach);
}
