import { clamp, lerp, seeded } from '../core/math';

export const BALL = 0.0095, POCKETS = 37, STEP = (Math.PI * 2) / POCKETS;
export const BOWL = {
  wall: 0.384, rim: 0.105, track: 0.0682, lip: 0.286, lipHigh: 0.0388,
  ring: 0.2845, ringHigh: 0.0372, mouth: 0.234, mouthHigh: 0.0262, floor: 0.0135, hub: 0.187,
  cone: 0.075, coneHigh: 0.052, fretHigh: 0.0245, fret: 0.0011,
} as const;
export const DIAMONDS = { many: 8, r: 0.331, long: 0.0185, thick: 0.0052 } as const;

export type Knock = 'diamond' | 'fret' | 'wood' | 'settle';
export const CRUISE = 1.75, SETTLES = 0.5;
export interface Hit { t: number; what: Knock; hard: number }
export interface Place { a: number; r: number; y: number }
export interface Throw { rolls: number; down: number; laps: number; hits: readonly Hit[]; rest: Place; ball(t: number): Place; rotor(t: number): number; turning(t: number): number; pace(t: number): number }

const { sin, cos, hypot, abs, atan2, exp, round, min, max, PI } = Math;
const G = 9.81, H = 1 / 2000, KEEP = 8, SLOWS = 0.012, LONGEST = 7;
const slope = (BOWL.track - BOWL.lipHigh) / (BOWL.wall - BOWL.lip), tilt = Math.atan(slope);
const heightOf = (r: number): number => BOWL.lipHigh + (r - BOWL.lip) * slope;
const EDGE = { r: BOWL.wall - BALL, y: heightOf(BOWL.wall - BALL) + BALL / cos(tilt) };
const LEAVES = Math.sqrt((G * slope) / EDGE.r);

type Side = [r0: number, y0: number, r1: number, y1: number, turns: boolean, bounce: number, grip: number];
const SIDES: readonly Side[] = [
  [BOWL.wall, BOWL.track, BOWL.wall, BOWL.rim + 0.05, false, 0.35, 0],
  [BOWL.lip, BOWL.lipHigh, BOWL.wall, BOWL.track, false, 0.42, 0.25],
  [BOWL.mouth, BOWL.mouthHigh, BOWL.ring, BOWL.ringHigh, true, 0.42, 0.25],
  [BOWL.mouth, BOWL.floor, BOWL.mouth, BOWL.mouthHigh, true, 0.36, 0.2],
  [BOWL.hub, BOWL.floor, BOWL.mouth, BOWL.floor, true, 0.4, 0.35],
  [BOWL.cone, BOWL.coneHigh, BOWL.hub, BOWL.floor, true, 0.36, 0.2],
  [0, BOWL.coneHigh + 0.04, BOWL.cone, BOWL.coneHigh, true, 0.36, 0.2],
];

interface Flight { path: Float64Array; count: number; down: number; hits: Hit[]; pocket: number; rest: Place }

function falls(speed: number, start: number, slows: number, from: number, turning: (t: number) => number): Flight | null {
  let x = sin(start) * EDGE.r, y = EDGE.y, z = -cos(start) * EDGE.r;
  let vx = cos(start) * speed * EDGE.r, vy = 0, vz = sin(start) * speed * EDGE.r;
  let wx = vz / BALL, wy = 0, wz = -vx / BALL, rho = from, angle = start, quiet = 0;
  const most = Math.ceil(LONGEST / H), path = new Float64Array(((most / KEEP) | 0) * 3 + 6), hits: Hit[] = [];
  let count = 0, was = start;
  const meet = (nx: number, ny: number, nz: number, deep: number, turn: number, bounce: number, grip: number): number => {
    x += nx * deep; y += ny * deep; z += nz * deep;
    const ux = -z * turn, uz = x * turn, vn = (vx - ux) * nx + vy * ny + (vz - uz) * nz;
    if (vn >= 0) return 0;
    const j = -vn * (1 + (vn < -0.09 ? bounce : 0));
    vx += nx * j; vy += ny * j; vz += nz * j;
    let tx = vx - ux - BALL * (wy * nz - wz * ny), ty = vy - BALL * (wz * nx - wx * nz), tz = vz - uz - BALL * (wx * ny - wy * nx);
    const off = tx * nx + ty * ny + tz * nz;
    tx -= nx * off; ty -= ny * off; tz -= nz * off;
    const slip = hypot(tx, ty, tz);
    if (slip > 1e-9 && grip > 0) {
      const k = min(grip * j, (slip * 2) / 7) / slip, s = (k * 5) / (2 * BALL);
      vx -= tx * k; vy -= ty * k; vz -= tz * k;
      wx += (ny * tz - nz * ty) * s; wy += (nz * tx - nx * tz) * s; wz += (nx * ty - ny * tx) * s;
    }
    return -vn;
  };
  for (let i = 0; i < most; i++) {
    const t = i * H, turn = turning(t);
    rho += turn * H;
    vy -= G * H;
    x += vx * H; y += vy * H; z += vz * H;
    let r = hypot(x, z), on = false;
    const knock = (what: Knock, hard: number): void => { if (hard > 0.12) { const last = hits[hits.length - 1]; if (last && t - last.t < 0.012) { if (hard > last.hard) { last.hard = hard; last.what = what; } } else hits.push({ t, what, hard }); } };
    for (const [r0, y0, r1, y1, turns, bounce, grip] of SIDES) {
      const dr = r1 - r0, dy = y1 - y0, k = clamp(((r - r0) * dr + (y - y0) * dy) / (dr * dr + dy * dy), 0, 1), cr = r - (r0 + dr * k), cy = y - (y0 + dy * k), d = hypot(cr, cy);
      if (d >= BALL || d < 1e-9) continue;
      const nr = cr / d, ny = cy / d;
      knock('wood', meet((x / r) * nr, ny, (z / r) * nr, BALL - d, turns ? turn : 0, bounce, grip));
      on = true; r = hypot(x, z);
      if (!turns && grip) { const f = 1 - min(1, (slows * EDGE.r * H) / max(1e-6, hypot(vx, vy, vz))); vx *= f; vy *= f; vz *= f; wx *= f; wy *= f; wz *= f; }
    }
    const a = atan2(x, -z);
    if (abs(r - DIAMONDS.r) < 0.04 && y < heightOf(r) + 0.04) {
      const part = (PI * 2) / DIAMONDS.many, n = round(a / part), at = n * part, radial = n % 2 === 0, ox = sin(at), oz = -cos(at), my = heightOf(DIAMONDS.r) + 0.002;
      const px = x - ox * DIAMONDS.r, py = y - my, pz = z - oz * DIAMONDS.r, lx = radial ? ox * cos(tilt) : -oz, ly = radial ? sin(tilt) : 0, lz = radial ? oz * cos(tilt) : ox;
      const k = clamp(px * lx + py * ly + pz * lz, -DIAMONDS.long, DIAMONDS.long), qx = px - lx * k, qy = py - ly * k, qz = pz - lz * k, d = hypot(qx, qy, qz), thick = DIAMONDS.thick * (1 - 0.6 * (k / DIAMONDS.long) ** 2);
      if (d < BALL + thick && d > 1e-9) knock('diamond', meet(qx / d, qy / d, qz / d, BALL + thick - d, 0, 0.5, 0.15));
    }
    if (y < BOWL.fretHigh + BALL + 0.002 && r > BOWL.hub - BALL && r < BOWL.mouth + BALL) {
      const local = atan2(x, -z) - rho, at = (Math.floor(local / STEP) + 0.5) * STEP + rho;
      for (const s of [at, at - STEP, at + STEP]) {
        const ox = sin(s), oz = -cos(s), side = x * -oz + z * ox, along = x * ox + z * oz, k = clamp(along, BOWL.hub, BOWL.mouth), h = min(y, BOWL.fretHigh);
        const qx = x - ox * k, qy = y - h, qz = z - oz * k, d = hypot(qx, qy, qz);
        if (abs(side) > BALL + BOWL.fret || d >= BALL + BOWL.fret || d < 1e-9) continue;
        knock('fret', meet(qx / d, qy / d, qz / d, BALL + BOWL.fret - d, turn, 0.52, 0.15));
      }
    }
    r = hypot(x, z);
    const low = y < BOWL.floor + BALL + 0.0012 && r < BOWL.mouth && r > BOWL.hub - 0.004;
    if (low && on) { const ux = -z * turn, uz = x * turn, f = 1 - 2.2 * H; vx = ux + (vx - ux) * f; vz = uz + (vz - uz) * f; wx *= f; wy *= f; wz *= f; }
    const now = atan2(x, -z);
    angle += Math.atan2(sin(now - was), cos(now - was)); was = now;
    if (r > BOWL.wall + 0.01 || y > 0.25 || y < 0) return null;
    if (i % KEEP === 0) { path[count * 3] = angle; path[count * 3 + 1] = r; path[count * 3 + 2] = y; count++; }
    quiet = low && hypot(vx + z * turn, vy, vz - x * turn) < 0.035 ? quiet + H : 0;
    if (quiet > 0.12) return { path, count, down: t, hits, pocket: round((angle - rho) / STEP), rest: { a: angle - rho, r, y } };
  }
  return null;
}

const wrapped = (a: number): number => a - Math.floor(a / (PI * 2)) * PI * 2;

export function thrown(seed: number, pocket: number): Throw {
  const dice = seeded(seed);
  for (;;) {
    const rolls = lerp(8.8, 10.2, dice()), slows = lerp(0.78, 0.94, dice()), leaves = LEAVES * 1.02, first = dice() * PI * 2, push = lerp(2.15, 2.5, dice()), side = dice() * PI * 2;
    const turning = (t: number): number => -push * exp(-SLOWS * t), rotorAt = (t: number): number => side + (push / SLOWS) * (exp(-SLOWS * t) - 1);
    const f = falls(leaves, first, slows, rotorAt(rolls), (t) => turning(rolls + t));
    if (!f || !f.hits.some((h) => h.what === 'diamond') || f.hits.filter((h) => h.what === 'fret').length < 2) continue;
    const shift = (f.pocket - pocket) * STEP, step = KEEP * H, down = rolls + f.down, rest = { ...f.rest, a: f.rest.a - shift };
    const rotor = (t: number): number => rotorAt(t) + shift;
    return {
      rolls, down, rest, rotor, turning,
      laps: (leaves * rolls + (slows * rolls * rolls) / 2) / (PI * 2),
      hits: [...f.hits.map((h) => ({ ...h, t: h.t + rolls })), { t: max(rolls + f.hits[f.hits.length - 1].t + 0.05, down - SETTLES), what: 'settle', hard: 0.5 }],
      pace: (t) => (t < rolls ? leaves + slows * (rolls - t) : t < rolls + f.hits[0].t ? leaves * (1 - 0.6 * ((t - rolls) / f.hits[0].t)) : 0),
      ball(t) {
        if (t < rolls) { const left = rolls - max(0, t); return { a: first - leaves * left - (slows * left * left) / 2, r: EDGE.r, y: EDGE.y }; }
        if (t >= down) return { a: rest.a + rotor(t), r: rest.r, y: rest.y };
        const at = min((t - rolls) / step, f.count - 1), i = min(Math.floor(at), f.count - 2), k = at - i, p = f.path, v = (n: number): number => lerp(p[i * 3 + n], p[i * 3 + 3 + n], k);
        return { a: v(0), r: v(1), y: v(2) };
      },
    };
  }
}

export const TAKES = 3.5;
export function handed(t: number, from: number, speed: number, to: Throw): number {
  const end = to.rotor(TAKES), leaves = to.turning(TAKES), wants = from + ((leaves * 0.8 + speed * 0.2) * TAKES), goal = end + round((wants - end) / (PI * 2)) * PI * 2, u = max(0, t) / TAKES, v = 1 - u;
  if (u >= 1) return to.rotor(t) + goal - end;
  return (1 + 2 * u) * v * v * from + u * v * v * TAKES * speed + u * u * (3 - 2 * u) * goal - u * u * v * TAKES * leaves;
}
export const seedOf = (spin: number, number: number, last: readonly number[]): number => last.reduce((n, k) => (Math.imul(n, 31) + k + 1) | 0, spin * 37 + number) >>> 0;
export const pocketAt = (a: number): number => round(wrapped(a) / STEP) % POCKETS;
