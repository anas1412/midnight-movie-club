import type { Box } from '../world/colliders';

export interface Spot { x: number; z: number }

/** Whether a walker `r` wide can go straight from `a` to `b` without touching a box. */
export function clearLine(a: Spot, b: Spot, r: number, boxes: readonly Box[]): boolean {
  return !boxes.some((box) => {
    const t = box.turn ?? { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2, hw: (box.maxX - box.minX) / 2, hd: (box.maxZ - box.minZ) / 2, c: 1, s: 0 };
    // Both ends in the box's own square space, then the line clipped to its two pairs of sides.
    const into = (p: Spot): Spot => { const dx = p.x - t.x, dz = p.z - t.z; return { x: dx * t.c - dz * t.s, z: dx * t.s + dz * t.c }; };
    const p = into(a), q = into(b);
    let from = 0, to = 1;
    for (const [o, e, half] of [[p.x, q.x, t.hw + r], [p.z, q.z, t.hd + r]]) {
      const d = e - o;
      if (Math.abs(d) < 1e-9) { if (Math.abs(o) >= half) return false; continue; }
      const u = (-half - o) / d, v = (half - o) / d;
      from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
    }
    return to - from > 1e-6;
  });
}

/** The corners of a box, `r` clear of it. */
function corners(box: Box, r: number): Spot[] {
  const t = box.turn;
  if (!t) return [box.minX - r, box.maxX + r].flatMap((x) => [box.minZ - r, box.maxZ + r].map((z) => ({ x, z })));
  return [-t.hw - r, t.hw + r].flatMap((x) => [-t.hd - r, t.hd + r].map((z) => ({ x: t.x + x * t.c + z * t.s, z: t.z - x * t.s + z * t.c })));
}

/**
 * The shortest way on foot from `a` to `b` round the furniture, by its corners: the spots to walk to in
 * turn, `b` last; null when there is none within `most` metres. `inside` says where the floor is.
 */
export function wayRound(a: Spot, b: Spot, r: number, boxes: readonly Box[], inside: (p: Spot) => boolean, most: number): Spot[] | null {
  const spots = [a, b, ...boxes.flatMap((box) => corners(box, r + 0.03)).filter((p) => inside(p) && clearLine(p, p, r, boxes))];
  const far = spots.map(() => Infinity), via = spots.map(() => -1), done = spots.map(() => false);
  far[0] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < spots.length; k++) if (!done[k] && far[k] < (i < 0 ? Infinity : far[i])) i = k;
    if (i < 0 || far[i] > most) return null;
    if (i === 1) break;
    done[i] = true;
    for (let k = 1; k < spots.length; k++) {
      if (done[k]) continue;
      const d = far[i] + Math.hypot(spots[k].x - spots[i].x, spots[k].z - spots[i].z);
      // From where the guest stands, touching a box is allowed: they may be leaning on one already.
      if (d < far[k] && clearLine(spots[i], spots[k], i === 0 ? r - 0.02 : r, boxes)) { far[k] = d; via[k] = i; }
    }
  }
  const way: Spot[] = [];
  for (let k = 1; k > 0; k = via[k]) way.unshift(spots[k]);
  return way;
}
