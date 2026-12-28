import { clamp, smoothstep } from '../core/math';

export const CROUCH = 0.13, AIR = 0.54, LAND = 0.28;
export const DOWN = CROUCH + AIR, JUMP = DOWN + LAND;
export const RISE = 0.4;

const through = (t: number): number => clamp((t - CROUCH) / AIR, 0, 1);

export const riseAt = (t: number): number => { const u = through(t); return 4 * RISE * u * (1 - u); };

export interface Leap {
  bend: number;
  wind: number;
  toes: number;
  air: number;
  arms: number;
  drift: number;
  rise: number;
}
export const STILL: Readonly<Leap> = { bend: 0, wind: 0, toes: 0, air: 0, arms: 0, drift: 0, rise: 0 };

const DEEP = 0.6, SINK = 0.075;

export function leapAt(t: number, out: Leap): Leap {
  const u = through(t), k = clamp(t / CROUCH, 0, 1), after = t - DOWN, push = clamp((k - DEEP) / (1 - DEEP), 0, 1);
  out.wind = after < 0 ? smoothstep(0, DEEP, k) * (1 - push * push) : 0;
  out.bend = after < 0 ? out.wind : after < SINK ? Math.sin((Math.PI / 2) * (after / SINK)) : 1 - smoothstep(SINK, LAND, after);
  out.toes = push * push * (1 - smoothstep(0.1, 0.6, u));
  out.air = smoothstep(0, 0.32, u) * (1 - smoothstep(0.66, 1, u));
  out.arms = smoothstep(CROUCH * DEEP, CROUCH + AIR * 0.4, t) * (1 - smoothstep(DOWN - AIR * 0.25, JUMP, t));
  out.drift = u > 0 && u < 1 ? 1 - 2 * u : 0;
  out.rise = riseAt(t);
  return out;
}
