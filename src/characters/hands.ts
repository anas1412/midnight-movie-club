import { Quaternion, Vector3 } from 'three';
import { lerp, smoothstep } from '../core/math';
import { arm, put, type Gesture, type Reach } from './gesture';
import type { Grasp } from './grasp';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

export type Feat = 'place' | 'tap' | 'wave' | 'rake';
export interface Held { fingers: Vector3; palm: Vector3; elbow: Vector3 }
export interface Hands { at: [Vector3, Vector3]; grip: [number, number]; point: number; leans?: boolean; bow?: number; ways?: readonly [Held, Held]; alone?: boolean }
interface Doing { what: Feat; from: Vector3; to: Vector3; t: number }

export const LONG: Record<Feat, number> = { place: 1.15, tap: 1, wave: 1.1, rake: 1.2 }, LETS_GO = 0.62;
const { sin, PI, max, min } = Math, MOST = 3, HURRY = 1.7, FLAT = 0.03;
const spot = new Vector3();

export class TableHands implements Hands {
  at: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  grip: [number, number] = [0.25, 0.25];
  point = 0;
  private queue: Doing[] = [];
  private t = 0;

  constructor(private rests: readonly [Vector3, Vector3]) { this.at[0].copy(rests[0]); this.at[1].copy(rests[1]); }

  get busy(): boolean { return this.queue.length > 0; }
  do(what: Feat, from: Vector3, to: Vector3): void { if (this.queue.length < MOST) this.queue.push({ what, from: from.clone(), to: to.clone(), t: 0 }); }

  update(dt: number): void {
    this.t += dt;
    const [left, right] = this.at, [l, r] = this.rests, now = this.queue[0];
    left.copy(l); left.y += 0.004 * max(0, sin(this.t * 1.1)); this.grip[0] = 0.22 + 0.05 * sin(this.t * 0.8);
    this.point = 0;
    if (!now) { right.lerp(r, 1 - Math.exp(-9 * dt)); this.grip[1] += (0.25 - this.grip[1]) * (1 - Math.exp(-9 * dt)); return; }
    now.t = min(1, now.t + (dt / LONG[now.what]) * (this.queue.length > 1 ? HURRY : 1));
    const u = now.t, home = 1 - smoothstep(0.75, 1, u);
    if (now.what === 'place' || now.what === 'rake') {
      const [a, b] = now.what === 'place' ? [now.from, now.to] : [now.to, now.from], over = smoothstep(0.28, LETS_GO, u);
      spot.copy(r).lerp(a, smoothstep(0, 0.24, u)).lerp(b, over);
      spot.y += (now.what === 'place' ? 0.075 : 0.012) * sin(PI * over) + 0.05 * sin(PI * min(1, u / 0.24)) * (u < 0.24 ? 1 : 0);
      this.grip[1] = now.what === 'place' ? lerp(0.25, 0.85, smoothstep(0.1, 0.24, u)) * (1 - 0.7 * smoothstep(LETS_GO - 0.03, LETS_GO + 0.08, u)) : 0.45;
    } else {
      const there = smoothstep(0, 0.25, u) * home;
      spot.copy(r).lerp(now.to, there);
      if (now.what === 'tap') { this.point = there; spot.y += 0.05 * there * Math.abs(sin(PI * 2 * smoothstep(0.25, 0.75, u))); this.grip[1] = lerp(0.25, 0.8, there); }
      else { const s = sin(PI * 3 * smoothstep(0.22, 0.8, u)) * 0.075 * there; spot.x += (now.to.x - now.from.x) * (s / 0.1); spot.z += (now.to.z - now.from.z) * (s / 0.1); spot.y += 0.05 * there; this.grip[1] = lerp(0.25, 0.05, there); }
    }
    spot.lerp(r, now.what === 'place' || now.what === 'rake' ? 1 - home : 0);
    right.copy(spot);
    if (u >= 1) this.queue.shift();
  }
}

export const LETS_FLY = 0.13;
export interface Thrower { shoulder: Vector3; waist: number; half: number; long: number; palm: number; aside: number; front(y: number): number }
const AIMS = { far: 0.74, rise: 0.8 }, OFF_FACE = 0.03;
export function throwerOf(spec: CharacterSpec, rig: Rig, r: Reach, eyes: number): Thrower {
  const chest = rig.rest('chest'), up = rig.rest('head').y + eyes, long = r.upper + r.fore, shoulder = new Vector3(r.shoulder.x, r.shoulder.y + chest.y - up, r.shoulder.z + chest.z);
  const face = spec.body.filter((p) => ['neck', 'head'].includes(p.bone) && !p.paint && !p.carve), y = up + shoulder.y + sin(AIMS.rise) * AIMS.far * long + r.palm, z = shoulder.z + Math.cos(AIMS.rise) * AIMS.far * long;
  let aside = 0;
  while (aside < 0.12 && face.some((p) => p.dist(-shoulder.x - aside, y, z) < r.half + OFF_FACE)) aside += 0.005;
  return { shoulder, waist: chest.y + r.shoulder.y - rig.rest('spine').y, half: r.half, long, palm: r.palm, aside, front: (y) => r.front(y + up - chest.y) + chest.z };
}
const THROW = 0.75, STRETCH = 0.985, OFF_BELLY = 0.07, MOST_BOW = 0.4, HAND = 0.045, UNDER_SIGHT = 0.17, across = new Vector3(), ahead = new Vector3(), joint = new Vector3(), knuckle = new Vector3(), aimed = new Vector3(), lowered = new Vector3(), mix = (out: Vector3, eye: Vector3, a: number, b: number, c: number): Vector3 => out.copy(eye).addScaledVector(ahead, a).addScaledVector(across, b).setY(eye.y + c);
export class ThrowingHands implements Hands {
  at: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  grip: [number, number] = [0.6, 0.7];
  point = 0;
  bow = 0;
  readonly ways: readonly [Held, Held] = [0, 1].map(() => ({ fingers: new Vector3(), palm: new Vector3(), elbow: new Vector3() })) as [Held, Held];
  private t = -1;
  private drawn = 0;
  private up = 0;
  private met = false;

  constructor(private body: Thrower, private own = false) {}

  get throwing(): boolean { return this.t >= 0; }
  get holding(): boolean { return this.t >= 0 && this.t < LETS_FLY; }
  throw(): void { this.t = 0; }

  private from(out: Vector3, eye: Vector3, side: number, inward: number, far: number, rise: number): Vector3 {
    const { shoulder, long } = this.body;
    return mix(out, eye, shoulder.z + Math.cos(rise) * far * long, side * shoulder.x * inward, shoulder.y + sin(rise) * far * long);
  }
  private low(out: Vector3, eye: Vector3, side: number, fingers: Vector3): Vector3 {
    const { palm, front } = this.body;
    this.from(out, eye, side, 0.85, 0.74, side < 0 ? -0.5 : -0.7);
    const y = out.y - eye.y, short = front(y) + OFF_BELLY - (out.x - eye.x) * ahead.x - (out.z - eye.z) * ahead.z;
    return out.addScaledVector(ahead, max(0, short)).addScaledVector(fingers, palm);
  }
  private shoulder(out: Vector3, eye: Vector3, side: number, bow = this.bow): Vector3 {
    const { shoulder: { x, y, z }, waist } = this.body;
    return mix(out, eye, z * Math.cos(bow) + waist * sin(bow), side * x, y - waist * (1 - Math.cos(bow)) - z * sin(bow));
  }
  private stoop(at: Vector3, eye: Vector3, fingers: Vector3): number {
    const { long, palm } = this.body;
    joint.copy(at).addScaledVector(fingers, -palm);
    let bow = 0;
    while (bow < MOST_BOW && this.shoulder(knuckle, eye, 1, bow).distanceTo(joint) > long * STRETCH) bow += 0.01;
    return bow;
  }
  private within(at: Vector3, eye: Vector3, side: number, fingers: Vector3): void {
    const { long, palm } = this.body;
    this.shoulder(joint, eye, side);
    at.addScaledVector(fingers, -palm).sub(joint).clampLength(0, long * STRETCH).add(joint).addScaledVector(fingers, palm);
  }

  update(dt: number, eye: Vector3, yaw: number, brow: number, drawing: boolean, ready: boolean, pulling: Vector3 | null, sight = UNDER_SIGHT): void {
    const k = 1 - Math.exp(-10 * dt), [l, r] = this.at, [lw, rw] = this.ways;
    ahead.set(sin(yaw), 0, Math.cos(yaw)); across.set(-Math.cos(yaw), 0, sin(yaw));
    if (this.t >= 0 && (this.t += dt) > THROW) this.t = -1;
    const flying = this.t >= 0, out = flying ? smoothstep(0, LETS_FLY, this.t) : 0, after = flying ? smoothstep(LETS_FLY, 0.32, this.t) : 0, home = flying ? smoothstep(0.45, THROW, this.t) : 0;
    if (!flying) this.drawn += ((drawing ? 1 : 0) - this.drawn) * k; else if (out === 1) this.drawn = 0;
    const back = this.drawn * (1 - out);
    this.up += ((ready || flying ? 1 : 0) - this.up) * k * 0.7;
    const raised = flying ? 1 - home : this.up;
    lw.fingers.copy(ahead).addScaledVector(across, 0.35).setY(0.15).normalize(); lw.palm.copy(across).multiplyScalar(0.7).setY(0.6); lw.elbow.copy(across).multiplyScalar(-0.5).setY(-1);
    this.low(l, eye, -1, lw.fingers);
    aimed.copy(ahead).multiplyScalar(lerp(0.35, 1, out)).addScaledVector(across, -0.3 * (1 - out)).setY(lerp(1, 0.25, out) - 0.9 * after).normalize();
    lowered.copy(ahead).addScaledVector(across, -0.2).setY(0.1).normalize();
    if (pulling) rw.fingers.copy(pulling).sub(mix(joint, eye, this.body.shoulder.z, this.body.shoulder.x, this.body.shoulder.y)).normalize();
    else rw.fingers.copy(lowered).lerp(aimed, raised).normalize();
    if (this.own) {
      const far = lerp(0.3 - 0.09 * back, 0.4, out) + 0.06 * after, big = this.body.half - HAND;
      mix(aim, eye, brow + far, 0.056 + 0.009 * back - 0.001 * out + big, lerp(-0.053 + 0.023 * back, 0.005, out) - 0.12 * after + (sight - UNDER_SIGHT) * far - big * 0.8);
    }
    else this.from(aim, eye, 1, 1, lerp(AIMS.far, 0.97, out), lerp(AIMS.rise, 0.42, out) - 0.5 * after).addScaledVector(aimed, this.body.palm).addScaledVector(across, this.body.aside * (1 - out));
    this.low(spot, eye, 1, lowered).lerp(aim, raised);
    if (pulling) spot.copy(pulling);
    if (!this.met) { r.copy(spot); this.met = true; } else r.lerp(spot, flying ? 1 : k);
    this.bow += ((this.own && !pulling ? this.stoop(aim, eye, aimed) * raised : 0) - this.bow) * k;
    this.within(l, eye, -1, lw.fingers); this.within(r, eye, 1, rw.fingers);
    rw.palm.copy(across).multiplyScalar(-1).addScaledVector(ahead, 0.25).setY(pulling ? 0 : -0.5 * out); rw.elbow.copy(across).multiplyScalar(0.35).addScaledVector(ahead, 0.15).setY(-1);
    this.grip[1] = pulling ? 0.6 : lerp(0.62, 0.05, out * (1 - home));
  }
}

export class PullingHands implements Hands {
  readonly leans = true;
  at: [Vector3, Vector3];
  grip: [number, number] = [0.25, 0.25];
  point = 0;
  readonly ways: readonly [Held, Held] = [0, 1].map(() => ({ fingers: new Vector3(), palm: new Vector3(), elbow: new Vector3() })) as [Held, Held];
  private on = 0;
  private out = new Vector3();
  private side = new Vector3();
  private aim = new Vector3();

  constructor(yaw: number, private rests: readonly [Vector3, Vector3], readonly alone = false) {
    this.at = [rests[0].clone(), rests[1].clone()];
    this.out.set(sin(yaw), 0, Math.cos(yaw)); this.side.set(-Math.cos(yaw), 0, sin(yaw));
  }

  get busy(): boolean { return this.on > 0.12; }

  update(dt: number, knob: Vector3, gripping: boolean): void {
    this.on += ((gripping ? 1 : 0) - this.on) * (1 - Math.exp(-14 * dt));
    this.ways.forEach((w, i) => { const s = i ? 1 : -1, k = i ? this.on : 0; w.fingers.copy(this.out).addScaledVector(this.side, -0.15 * s).setY(-0.1 - 0.25 * k); w.palm.copy(this.out).multiplyScalar(0.3 * k).setY(-1); w.elbow.copy(this.side).multiplyScalar(0.7 * s).addScaledVector(this.out, -0.4).setY(-0.7); });
    if (this.alone) { const w = this.ways[1]; w.fingers.copy(this.out).addScaledVector(this.side, -0.25).setY(0.05); w.palm.copy(this.side).multiplyScalar(-1).addScaledVector(this.out, -0.25); w.elbow.copy(this.side).multiplyScalar(0.35).addScaledVector(this.out, -0.3).setY(-1); }
    const [l, r] = this.at;
    l.copy(this.rests[0]); l.y += FLAT;
    this.aim.copy(this.rests[1]); this.aim.y += FLAT;
    this.aim.lerp(this.alone ? spot.copy(knob).addScaledVector(this.side, 0.032) : spot.copy(knob).addScaledVector(this.out, 0.012).setY(knob.y + 0.034), this.on);
    r.copy(this.aim);
    this.grip[1] = lerp(0.25, 0.8, this.on);
  }
}

const aim = new Vector3(), down = new Vector3(), on = new Vector3(), pole = new Vector3(), to = new Vector3(), turn = new Quaternion(), root = new Quaternion();
export class HandsOn {
  weight = 0;
  lean = 0;
  private g: Gesture = { uses: [true, true], arms: [arm(), arm()], spine: new Vector3(), head: new Vector3(), chest: new Vector3(), shut: 0, ears: 0, wag: 0, wings: 0, body: null };
  private curl = [0, 1].map((): Grasp => ({ fingers: 0, tips: 0, thumb: new Vector3(0.7, -0.35, 0.6).normalize(), x: 0, y: 0 }));
  private last: Hands | null = null;

  constructor(private rig: Rig, private reach: Reach) {}

  update(dt: number, want: Hands | null, free: readonly [boolean, boolean]): Gesture | null {
    if (want) this.last = want;
    this.weight = Math.max(0, Math.min(1, this.weight + (want ? dt : -dt) / 0.35));
    if (!this.weight || !this.last) { this.last = null; this.lean = 0; return null; }
    const { g, reach: r } = this, h = this.last, chest = this.rig.bone('chest');
    chest.updateWorldMatrix(true, false);
    chest.getWorldQuaternion(root); turn.copy(root).invert();
    let far = 0;
    if (h.bow !== undefined) this.lean = h.bow;
    for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const a = g.arms[i], c = this.curl[i];
      g.uses[i] = free[i] && !(h.alone && !i);
      const way = h.ways?.[i];
      to.copy(h.at[i]); if (!way) to.y += r.thick + FLAT + h.grip[i] * 0.02;
      chest.worldToLocal(to);
      if (way) {
        if (h.leans) far = max(far, to.distanceTo(pole.copy(r.shoulder).setX(r.shoulder.x * side)) / (r.upper + r.fore + r.palm * 0.8));
        a.fingers.copy(way.fingers).applyQuaternion(turn).normalize();
        a.palm.copy(way.palm).applyQuaternion(turn); a.palm.addScaledVector(a.fingers, -a.palm.dot(a.fingers)).normalize();
        c.fingers = 0.05 + h.grip[i] * 0.8; c.tips = 0.25 + h.grip[i] * 0.75; a.grasp = c;
        put(a, r, side, to, pole.copy(way.elbow).applyQuaternion(turn));
        continue;
      }
      down.set(0, -1, 0).applyQuaternion(turn);
      on.copy(to).sub(pole.copy(r.shoulder).setX(r.shoulder.x * side)); on.x = on.x * 0.55 - side * 0.05;
      far = max(far, to.distanceTo(pole) / (r.upper + r.fore + r.palm * 0.8));
      a.fingers.copy(on).addScaledVector(down, -on.dot(down)).normalize();
      a.palm.copy(down);
      const point = i ? h.point : 0;
      if (point > 0) { a.fingers.addScaledVector(down, 0.5 * point).normalize(); a.palm.addScaledVector(a.fingers, -a.palm.dot(a.fingers)).normalize(); }
      c.fingers = 0.05 + h.grip[i] * 0.8; c.tips = 0.25 + h.grip[i] * 0.75; a.grasp = c;
      put(a, r, side, to, pole.set(side, -0.55, -0.35));
    }
    if (h.bow === undefined) this.lean = Math.max(0, Math.min(0.32, this.lean + Math.max(-0.6, Math.min(0.6, (far - 0.97) * 4)) * dt * 3));
    return g;
  }
}
