import { Quaternion, Vector3 } from 'three';
import { lerp, smoothstep } from '../core/math';
import { arm, put, type Gesture, type Reach } from './gesture';
import type { Grasp } from './grasp';
import type { Rig } from './rig';

export type Feat = 'place' | 'tap' | 'wave' | 'rake';
export interface Hands { at: [Vector3, Vector3]; grip: [number, number]; point: number }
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

const down = new Vector3(), on = new Vector3(), pole = new Vector3(), to = new Vector3(), turn = new Quaternion(), root = new Quaternion();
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
    for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const a = g.arms[i], c = this.curl[i];
      g.uses[i] = free[i];
      to.copy(h.at[i]); to.y += r.thick + FLAT + h.grip[i] * 0.02;
      chest.worldToLocal(to);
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
    this.lean = Math.max(0, Math.min(0.32, this.lean + Math.max(-0.6, Math.min(0.6, (far - 0.97) * 4)) * dt * 3));
    return g;
  }
}
