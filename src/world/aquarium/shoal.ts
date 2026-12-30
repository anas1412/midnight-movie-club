export const WATER = { half: 0.575, back: 0.06, glass: 0.41, floor: 0.8, top: 1.285, rim: 1.315 } as const;

export const bedAt = (x: number, z: number): number => {
  const back = (WATER.glass - z) / (WATER.glass - WATER.back);
  return WATER.floor + 0.034 + 0.034 * back ** 1.3 + 0.007 * Math.sin(x * 9 + 1.3) * Math.cos(z * 11) + 0.004 * Math.sin(x * 23 + z * 17) + 0.022 * Math.exp(-(((x + 0.34) / 0.2) ** 2)) * back;
};

export interface Lump { x: number; y: number; z: number; r: number }
export const ROCKS: readonly Lump[] = [
  { x: -0.4, y: 0.89, z: 0.17, r: 0.095 }, { x: -0.29, y: 0.87, z: 0.2, r: 0.068 }, { x: -0.44, y: 1.0, z: 0.15, r: 0.066 },
  { x: -0.36, y: 1.06, z: 0.15, r: 0.05 }, { x: -0.21, y: 0.86, z: 0.15, r: 0.05 }, { x: 0.4, y: 0.865, z: 0.16, r: 0.055 },
];

export const LIMBS: readonly { line: readonly [number, number, number][]; thick: number; thin: number }[] = [
  { line: [[0.46, 0.845, 0.2], [0.36, 0.9, 0.17], [0.24, 0.985, 0.18], [0.13, 1.03, 0.2], [0.04, 1.02, 0.25], [-0.02, 0.975, 0.28]], thick: 0.026, thin: 0.006 },
  { line: [[0.33, 0.915, 0.17], [0.31, 1.0, 0.14], [0.24, 1.08, 0.13], [0.2, 1.15, 0.15], [0.12, 1.19, 0.17]], thick: 0.015, thin: 0.0035 },
  { line: [[0.25, 0.98, 0.18], [0.2, 0.94, 0.23], [0.16, 0.885, 0.27], [0.13, 0.84, 0.29]], thick: 0.013, thin: 0.007 },
  { line: [[0.15, 1.028, 0.2], [0.1, 1.09, 0.2], [0.03, 1.12, 0.22]], thick: 0.008, thin: 0.002 },
];
const SOLID: readonly Lump[] = [...ROCKS, ...LIMBS.flatMap(({ line, thick }) => line.slice(1).flatMap((b, i) => [0.25, 0.75].map((k) => { const a = line[i]; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, r: thick * 0.7 }; })))];

export interface Fish {
  long: number; x: number; y: number; z: number;
  yaw: number; pitch: number; speed: number;
  beat: number; effort: number; bend: number; row: number;
  goal: { x: number; y: number; z: number };
  left: number; mood: 'cruise' | 'rest' | 'graze' | 'greet';
  kick: number;
}
export interface Visitor { x: number; z: number }

const LENGTHS = [0.13, 0.112, 0.12, 0.138, 0.1, 0.125, 0.095, 0.105, 0.09];
export const SHOAL = LENGTHS.length;
export const TAIL = 0.95, NOSE = 0.45;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const turnTo = (from: number, to: number): number => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Shoal {
  readonly fish: Fish[];
  constructor(private roll: () => number = dice(1926)) {
    this.fish = LENGTHS.map((long, i) => {
      const f: Fish = { long, x: -0.42 + (i / (SHOAL - 1)) * 0.84, y: 0.98 + ((i * 5) % 7) * 0.035, z: i % 2 ? 0.29 : 0.19, yaw: roll() < 0.5 ? 0 : Math.PI, pitch: 0, speed: 0.04, beat: roll() * 6, effort: 0.3, bend: 0, row: roll() * 6, goal: { x: 0, y: 1, z: 0.23 }, left: 0, mood: 'cruise', kick: roll() };
      this.wander(f, null);
      return f;
    });
  }

  private wander(f: Fish, visitor: Visitor | null): void {
    const roll = this.roll, r = roll(), near = f.long * 0.35;
    const { half, glass, back } = WATER;
    f.mood = visitor && r < 0.72 ? 'greet' : r < 0.5 ? 'cruise' : r < 0.78 ? 'rest' : 'graze';
    f.left = f.mood === 'rest' ? 2 + roll() * 5 : 3 + roll() * 5;
    if (f.mood === 'greet') f.goal = { x: clamp(visitor!.x + (roll() - 0.5) * 0.4, -half + 0.1, half - 0.1), y: 1.02 + roll() * 0.2, z: glass - near - roll() * 0.05 };
    else if (f.mood === 'rest') f.goal = { x: f.x + Math.cos(f.yaw) * 0.12, y: clamp(f.y + (roll() - 0.5) * 0.06, 0.95, 1.2), z: f.z };
    else {
      const far = f.x > 0 ? -1 : 1;
      f.goal = { x: (roll() < 0.8 ? far : -far) * (0.12 + roll() * 0.36), y: 0.95 + roll() * 0.27, z: back + 0.05 + roll() * (glass - back - 0.1) };
      if (f.mood === 'graze') { f.goal.z = 0.24 + roll() * 0.12; f.goal.y = bedAt(f.goal.x, f.goal.z) + f.long * 0.38; }
    }
  }

  step(seconds: number, visitor: Visitor | null = null): void {
    for (let left = Math.min(seconds, 0.2); left > 1e-6; left -= 1 / 30) this.move(Math.min(left, 1 / 30), visitor);
  }

  private move(dt: number, visitor: Visitor | null): void {
    const { half, back, glass, top } = WATER;
    this.fish.forEach((f, i) => {
      f.left -= dt;
      const dx = f.goal.x - f.x, dy = f.goal.y - f.y, dz = f.goal.z - f.z, flat = Math.hypot(dx, dz);
      if (f.left < 0 || (flat < 0.05 && f.mood === 'cruise')) this.wander(f, visitor);
      const there = flat < 0.05, grazing = f.mood === 'graze' && there;
      const face = f.mood === 'greet' && there && visitor ? Math.atan2(-(visitor.z - f.z), visitor.x - f.x) : there || f.mood === 'rest' ? f.yaw + Math.sin(f.row * 0.11 + i) * 0.1 : Math.atan2(-dz, dx);
      const off = turnTo(f.yaw, face), turn = clamp(off * 1.9, -2.1, 2.1);
      f.bend += (clamp(turn * 0.42, -0.8, 0.8) - f.bend) * Math.min(1, dt * 6);
      f.yaw += turn * dt;
      const wish = there || f.mood === 'rest' ? 0.012 : f.mood === 'greet' ? 0.13 : 0.085;
      f.kick -= dt * (0.55 + wish * 5);
      if (f.kick < 0) f.kick = 0.75 + this.roll() * 0.6;
      const push = f.kick > 0.55 ? 1 : 0.12;
      f.speed += (wish * (0.45 + push * 0.85) * (1 - Math.min(0.6, Math.abs(off) * 0.35)) - f.speed) * Math.min(1, dt * (push === 1 ? 3 : 1.1));
      const work = clamp(f.speed * 4.5 * push + Math.abs(turn) * 0.3 + 0.1, 0.1, 1);
      f.effort += (work - f.effort) * Math.min(1, dt * 4);
      f.beat += dt * (2.6 + f.effort * 12);
      f.row += dt * (there || f.mood === 'rest' ? 5.5 : 3);
      const climb = clamp(dy * 0.8, -0.05, 0.05), nod = grazing ? -0.62 + Math.sin(f.row * 0.8) * 0.12 : clamp(Math.atan2(climb, Math.max(f.speed, 0.05)), -0.55, 0.45);
      f.pitch += (nod - f.pitch) * Math.min(1, dt * 2.2);
      f.x += Math.cos(f.yaw) * f.speed * dt; f.z -= Math.sin(f.yaw) * f.speed * dt; f.y += (climb + Math.sin(f.row * 0.23 + i * 2) * 0.003) * dt;
      this.fish.forEach((o, j) => {
        if (i === j) return;
        const ax = f.x - o.x, ay = (f.y - o.y) * 1.5, az = f.z - o.z, d = Math.hypot(ax, ay, az) || 1e-3, room = (f.long + o.long) * 0.46;
        if (d < room) { const s = Math.min(0.16, (room - d) * 3.2) * dt / d; f.x += ax * s; f.y += ay * s; f.z += az * s; }
      });
      for (const r of SOLID) {
        const ax = f.x - r.x, ay = f.y - r.y, az = f.z - r.z, d = Math.hypot(ax, ay, az) || 1e-3, room = r.r + f.long * 0.36;
        if (d < room) { const s = Math.min(1, dt * 5) * (room - d) / d; f.x += ax * s; f.y += ay * s; f.z += az * s; }
      }
      const c = Math.cos(f.yaw) * Math.cos(f.pitch), s = -Math.sin(f.yaw) * Math.cos(f.pitch), fat = f.long * 0.16;
      const ahead = (v: number): number => f.long * (v > 0 ? NOSE : TAIL) * Math.abs(v);
      f.x = clamp(f.x, -half + ahead(-c) + fat * Math.abs(s), half - ahead(c) - fat * Math.abs(s));
      f.z = clamp(f.z, back + ahead(-s) + fat, Math.max(back + ahead(-s) + fat, glass - ahead(s) - fat));
      f.y = clamp(f.y, bedAt(f.x, f.z) + f.long * (0.24 + 0.5 * Math.max(0, -Math.sin(f.pitch))), top - f.long * 0.42);
    });
  }
}
