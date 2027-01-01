import { Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';
import { MIXED, SHAKE, type Hold } from '../characters/holding';
import { COUNTERS } from '../world/layout';
import { BAR } from '../world/props/bar';
import { PINT } from '../world/props/tap';
import { DRINKS } from './drinks';

export type Order = Hold & { what: 'order' };
export const COME = 1.1, SET = 0.6, GLIDE = 0.55, CARRY = 0.35;
export const PLACES = { laid: 0.16, given: 0.33, aside: 0.06 };

export interface Course { mixing: number; set: number; laid: number; grab: number; done: number }
export function courseOf(which: number): Course {
  const set = COME + (DRINKS[which].draught ? PINT.done + CARRY : (DRINKS[which].shaken ? SHAKE : 0) + MIXED), laid = set + SET + 0.12;
  return { mixing: COME, set, laid, grab: laid + 0.75, done: laid + 1.25 };
}

export const atTap = (o: Order): boolean => !!DRINKS[o.which].draught && o.t < COME + PINT.take;
export const glassX = (guestX: number): number => clamp(guestX - PLACES.aside, COUNTERS.below.x - 0.9, COUNTERS.below.x + 0.9);
export function glassAt(which: number, t: number, guestX: number, to: Vector3): Vector3 {
  const { laid } = courseOf(which), slid = 1 - (1 - clamp((t - laid) / GLIDE, 0, 1)) ** 3;
  return to.set(glassX(guestX), BAR.h, COUNTERS.below.z + PLACES.laid + (PLACES.given - PLACES.laid) * slid);
}
export const onCounter = (o: Order): boolean => { const { laid, grab } = courseOf(o.which); return o.t >= laid && o.t < grab; };

export function takes(o: Order, guestX: number): void {
  const { laid, grab, done } = courseOf(o.which);
  o.reach = smoothstep(laid + 0.1, grab - 0.08, o.t) * (1 - smoothstep(grab, done, o.t));
  o.has = o.t >= grab;
  if (o.t < grab) glassAt(o.which, Math.max(o.t, laid + GLIDE), guestX, o.at);
}

export function pours(o: Order, guestX: number, was: Hold | null): Hold | null {
  const { mixing, set, laid } = courseOf(o.which), { t, which } = o;
  if (t < mixing) return null;
  if (t < set) return { what: 'mix', which, t: t - mixing };
  if (t > laid + 0.5) return null;
  const hand: Order = was?.what === 'order' ? was : { what: 'order', which, t: 0, reach: 0, at: new Vector3(), has: true };
  hand.which = which;
  hand.reach = smoothstep(set, set + SET, t) * (1 - smoothstep(laid, laid + 0.45, t));
  hand.has = t < laid;
  glassAt(which, 0, guestX, hand.at);
  return hand;
}

export interface Asking { i: number; t: number }
export function servedNow(orders: readonly Asking[]): number | null {
  if (!orders.length) return null;
  return orders.reduce((a, b) => (b.t > a.t || (b.t === a.t && b.i < a.i) ? b : a)).i;
}
