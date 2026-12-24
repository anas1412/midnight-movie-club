import { clamp, smoothstep } from '../core/math';

/**
 * A jump, as a clock: everything about one follows from how long ago it began. So the walker (how high
 * the body is), the puppet (what its limbs do) and the other browsers in the room, which are told only
 * that one number, all show the same jump.
 */

/** How long each part lasts, in seconds: knees bending and pushing off, in the air, and knees taking the landing. */
export const CROUCH = 0.13, AIR = 0.54, LAND = 0.28;
/** When the feet are down again, and when the whole of it is over. */
export const DOWN = CROUCH + AIR, JUMP = DOWN + LAND;
/** How high the feet get, in metres. */
export const RISE = 0.4;

/** How far through the air, 0 leaving the floor to 1 back on it. */
const through = (t: number): number => clamp((t - CROUCH) / AIR, 0, 1);

/** How high the body is carried off the floor `t` seconds in: thrown up, and falling back exactly onto it. */
export const riseAt = (t: number): number => { const u = through(t); return 4 * RISE * u * (1 - u); };

/** What the limbs do at one moment of a jump. All 0 when there is none. */
export interface Leap {
  /** How far the knees are bent, 0..1: before the push, and after the landing. */
  bend: number;
  /** The part of `bend` that is before the push, when the arms are drawn back. */
  wind: number;
  /** Up on the toes, 0..1: pushing off. */
  toes: number;
  /** How far the legs are off the ground's business and into their pose in the air, 0..1. */
  air: number;
  /** How far the arms are up and out, 0..1: thrown up with the push, and coming down after the landing. */
  arms: number;
  /** 1 going up as fast as it gets, -1 coming down as fast, 0 on the floor: what loose things trail behind. */
  drift: number;
  /** How high the feet are, in metres. */
  rise: number;
}
export const STILL: Readonly<Leap> = { bend: 0, wind: 0, toes: 0, air: 0, arms: 0, drift: 0, rise: 0 };

/** The knees are at their deepest this far through the crouch, and this long after the landing. */
const DEEP = 0.6, SINK = 0.075;

export function leapAt(t: number, out: Leap): Leap {
  const u = through(t), k = clamp(t / CROUCH, 0, 1), after = t - DOWN, push = clamp((k - DEEP) / (1 - DEEP), 0, 1);
  // Straightened faster and faster into the push, so the body leaves the floor already moving.
  out.wind = after < 0 ? smoothstep(0, DEEP, k) * (1 - push * push) : 0;
  // The landing starts at the speed of the fall, and the knees bring it to rest.
  out.bend = after < 0 ? out.wind : after < SINK ? Math.sin((Math.PI / 2) * (after / SINK)) : 1 - smoothstep(SINK, LAND, after);
  out.toes = push * push * (1 - smoothstep(0.1, 0.6, u));
  out.air = smoothstep(0, 0.32, u) * (1 - smoothstep(0.66, 1, u));
  out.arms = smoothstep(CROUCH * DEEP, CROUCH + AIR * 0.4, t) * (1 - smoothstep(DOWN - AIR * 0.25, JUMP, t));
  out.drift = u > 0 && u < 1 ? 1 - 2 * u : 0;
  out.rise = riseAt(t);
  return out;
}
