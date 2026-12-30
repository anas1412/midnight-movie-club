import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import type { Rig } from './rig';
import type { V3 } from './sdf';
import type { BoneSpec } from './spec';

export const ROWS = 5;
export const COLUMNS = ['aL', 'bL', 'cL', '', 'cR', 'bR', 'aR'] as const;
const ANGLES = [1.98, 2.36, 2.75, Math.PI], ACROSS = COLUMNS.length, MIDDLE = 3, POINTS = (ROWS + 1) * ACROSS;
const LOOSE = 0.15;
export const capeBone = (row: number, column: number): string => `cape${row}${COLUMNS[column]}`;
export const capeHem = (ankle: number, shin: number): number => ankle + shin * 0.55;

function hangs(row: number, column: number, [x, y, z]: V3, hem: number): V3 {
  const k = row / ROWS, a = ANGLES[MIDDLE - Math.abs(column - MIDDLE)], side = Math.sin(a) * (column < MIDDLE ? 1 : -1), behind = Math.cos(a);
  const edge = x + 0.04 + 0.19 * k, back = 0.1 + 0.4 * x + 0.12 * k, r = lerp(edge, back, (a - ANGLES[0]) / (Math.PI - ANGLES[0]));
  return [column === MIDDLE ? 0 : side * r, lerp(y, hem, k), z + behind * r];
}

export function capeBones(shoulder: V3, hem: number): BoneSpec[] {
  return Array.from({ length: ROWS * ACROSS }, (_, i): BoneSpec => {
    const row = 1 + Math.floor(i / ACROSS), column = i % ACROSS;
    return { name: capeBone(row, column), parent: 'root', pos: hangs(row, column, shoulder, hem) };
  });
}

export function capePull(angle: number, y: number, side: 'L' | 'R', top: number, hem: number, arm: number): [string, number][] {
  const down = clamp(((top - y) / (top - hem)) * ROWS, 0, ROWS), row = Math.min(ROWS - 1, Math.floor(down)), part = down - row, v = row ? part : part + (1 - part) * LOOSE * smoothstep(top + arm, top, y), a = clamp(angle, ANGLES[0], Math.PI);
  let k = 0;
  while (k < MIDDLE - 1 && a > ANGLES[k + 1]) k++;
  const u = (a - ANGLES[k]) / (ANGLES[k + 1] - ANGLES[k]), of = (r: number, c: number): string => (r ? capeBone(r, side === 'L' ? c : ACROSS - 1 - c) : 'chest');
  const lower: [string, number][] = [[of(row + 1, k), v * (1 - u)], [of(row + 1, k + 1), v * u]];
  return row ? [[of(row, k), (1 - v) * (1 - u)], [of(row, k + 1), (1 - v) * u], ...lower] : [['chest', 1 - v], ...lower];
}

export interface Leg { hip: Vector3; knee: Vector3; ankle: Vector3; r: readonly [number, number, number] }
export interface Hang {
  back: [number, number, number];
  low: readonly [Quaternion, Quaternion, Quaternion];
  tall: number;
  sit: number;
  legs: readonly Leg[];
}
export interface Place { position: { x: number; y: number; z: number }; rotation: { y: number } }

const GRAVITY = 9.8, DRAG = 0.42, CALM = 2.5, HOME = 25, FLUTTER = 0.12, STIFF = 0.22, BEND = 0.9, FLAT = 0.5;
const NOBODY: readonly Leg[] = [];
const GAP = 0.035;
const OPEN = 1.3, GATHERED = 0.7, FASTEST = 9;
const X = new Vector3(1, 0, 0);
const at = new Vector3(), low = new Vector3(), sum = new Vector3(), turn = new Quaternion(), chestAt = new Vector3(), chestTurn = new Quaternion();
const down = new Vector3(), across = new Vector3(), out = new Vector3(), basis = new Matrix4(), edge = new Vector3(), near = new Vector3();

export class Cape {
  private rest: Vector3[] = [];
  private away: Vector3[] = [];
  private untwist: Quaternion[] = [];
  private lengths: { down: number; across: number; slant: number; other: number }[] = [];
  private share: { low: number; side: number; s: 1 | 2 }[] = [];
  private guide = this.points();
  private goal = this.points();
  private was = this.points();
  private p = this.points();
  private before = this.points();
  private v = this.points();
  private shown = this.points();
  private normals = this.points();
  private back = new Vector3();
  private last: { x: number; y: number; z: number; yaw: number } | null = null;
  private fresh = true;
  private time = 0;
  simple = false;

  constructor(private rig: Rig, hem: number, private hip: number) {
    const s = rig.rest('armL'), shoulder: V3 = [s.x, s.y, s.z];
    for (let i = 0; i < POINTS; i++) {
      const row = Math.floor(i / ACROSS), column = i % ACROSS, p = new Vector3(...hangs(row, column, shoulder, hem)), a = ANGLES[MIDDLE - Math.abs(column - MIDDLE)];
      this.rest.push(p);
      this.away.push(new Vector3(column === MIDDLE ? 0 : Math.sin(a) * (column < MIDDLE ? 1 : -1), 0, Math.cos(a)));
      this.share.push({ low: smoothstep(hip + 0.09, hip - 0.05, p.y), side: smoothstep(0.02, s.x * 0.85, Math.abs(p.x)), s: column <= MIDDLE ? 1 : 2 });
    }
    for (let i = 0; i < POINTS; i++) {
      const to = (j: number): number => this.rest[i].distanceTo(this.rest[j]), row = Math.floor(i / ACROSS), column = i % ACROSS;
      this.lengths.push({ down: row ? to(i - ACROSS) : 0, across: column ? to(i - 1) : 0, slant: row && column ? to(i - ACROSS - 1) : 0, other: row && column < ACROSS - 1 ? to(i - ACROSS + 1) : 0 });
      this.untwist.push(row ? this.frame(this.rest, i, new Quaternion()).invert() : new Quaternion());
    }
  }

  private points(): Vector3[] { return Array.from({ length: POINTS }, () => new Vector3()); }

  private frame(p: readonly Vector3[], i: number, into: Quaternion): Quaternion {
    const column = i % ACROSS;
    down.subVectors(p[i < POINTS - ACROSS ? i + ACROSS : i], p[i - ACROSS]).normalize();
    across.subVectors(p[column < ACROSS - 1 ? i + 1 : i], p[column ? i - 1 : i]);
    across.addScaledVector(down, -across.dot(down)).normalize();
    return into.setFromRotationMatrix(basis.makeBasis(across, down, out.crossVectors(across, down)));
  }

  private lead(h: Hang): void {
    const { rig } = this, hips = rig.bone('hips'), spine = rig.bone('spine'), chest = rig.bone('chest'), pin = rig.rest('armL'), rest = rig.rest('chest');
    chestTurn.copy(hips.quaternion);
    chestAt.copy(spine.position).applyQuaternion(chestTurn).add(hips.position);
    chestTurn.multiply(spine.quaternion);
    chestAt.add(at.copy(chest.position).applyQuaternion(chestTurn));
    chestTurn.multiply(chest.quaternion);
    for (let i = 0; i < POINTS; i++) {
      const { low: lower, side, s } = this.share[i], p = this.rest[i];
      sum.set(0, 0, 0);
      for (const [k, share] of [[0, 1 - side], [s, side]] as const) {
        if (share === 0) continue;
        const x = k === 0 ? 0 : k === 1 ? pin.x : -pin.x;
        turn.setFromAxisAngle(X, h.back[k]);
        low.set(p.x - x, (p.y - this.hip) * h.tall, p.z - pin.z).applyQuaternion(h.low[k]).add(at.set(0, this.hip - pin.y, 0));
        at.set(p.x - x, p.y - pin.y, p.z - pin.z).lerp(low, lower).applyQuaternion(turn);
        sum.addScaledVector(at.add(low.set(x, pin.y, pin.z)), share);
      }
      this.goal[i].copy(sum.sub(rest)).applyQuaternion(chestTurn).add(chestAt);
      this.normals[i].copy(this.away[i]).applyQuaternion(chestTurn).setY(0).normalize();
    }
    this.back.set(0, 0, -1).applyQuaternion(chestTurn).setY(0).normalize();
  }

  private settle(): void {
    for (let i = 0; i < POINTS; i++) { this.p[i].copy(this.goal[i]); this.guide[i].copy(this.goal[i]); this.v[i].set(0, 0, 0); }
    this.fresh = false;
  }

  private reach(i: number, j: number, least: number, most: number, k: number): void {
    const a = this.p[i], b = this.p[j], d = edge.subVectors(a, b).length();
    if (d < 1e-6) return;
    const want = clamp(d, least, most);
    if (want === d) return;
    edge.multiplyScalar(((want - d) / d) * k);
    if (j < ACROSS) { if (i >= ACROSS) a.add(edge); return; }
    a.addScaledVector(edge, 0.5); b.addScaledVector(edge, -0.5);
  }

  private unfold(i: number): void {
    const a = this.p[i], b = this.p[i - 1], long = this.lengths[i].across;
    edge.subVectors(this.guide[i], this.guide[i - 1]).normalize();
    const short = long * FLAT - near.subVectors(a, b).dot(edge);
    if (short > 0) { a.addScaledVector(edge, short / 2); b.addScaledVector(edge, -short / 2); }
  }

  private hold(i: number, legs: readonly Leg[]): void {
    const p = this.p[i], g = this.guide[i], n = this.normals[i];
    low.copy(p);
    for (const { hip, knee, ankle, r } of legs) for (const [from, to, r0, r1] of [[hip, knee, r[0], r[1]], [knee, ankle, r[1], r[2]]] as const) {
      edge.subVectors(to, from);
      const k = clamp(near.subVectors(p, from).dot(edge) / edge.lengthSq(), 0, 1), wide = lerp(r0, r1, k) + GAP;
      near.addScaledVector(edge, -k);
      const behind = near.dot(this.back), beside = near.lengthSq() - behind * behind, clear = wide * wide - beside;
      if (clear > 0 && behind < Math.sqrt(clear)) p.addScaledVector(this.back, Math.sqrt(clear) - behind);
    }
    if (i < 2 * ACROSS) { at.subVectors(p, g); const most = this.lengths[i].down * STIFF; if (at.lengthSq() > most * most) p.copy(g).add(at.setLength(most)); }
    let k = i;
    while (k >= 2 * ACROSS && this.guide[k].y < p.y) k -= ACROSS;
    const above = this.guide[k], below = this.guide[Math.min(k + ACROSS, i)], drop = above.y - below.y;
    near.copy(above).lerp(below, drop > 1e-4 ? clamp((above.y - p.y) / drop, 0, 1) : 1);
    for (const way of [n, this.back]) { const short = at.subVectors(near, p).dot(way); if (short > 0) p.addScaledVector(way, short); }
    this.before[i].add(low.subVectors(p, low));
  }

  private step(dt: number, passes: number, f: number, gone: Vector3, yaw: number, legs: readonly Leg[]): void {
    const { p, v, before, guide, was } = this, c = Math.cos(-yaw), s = Math.sin(-yaw);
    const spin = (q: Vector3): void => { const { x, z } = q; q.x = x * c + z * s; q.z = z * c - x * s; };
    this.time += dt;
    for (let i = 0; i < POINTS; i++) {
      was[i].copy(guide[i]).sub(gone); spin(was[i]);
      p[i].sub(gone); spin(p[i]); spin(v[i]);
      guide[i].lerp(this.goal[i], f);
      if (i < ACROSS) { p[i].copy(guide[i]); continue; }
      before[i].copy(p[i]);
      edge.subVectors(p[i], p[i - ACROSS]).normalize();
      near.copy(v[i]).addScaledVector(edge, -v[i].dot(edge));
      const wind = near.length(), wave = FLUTTER * Math.min(wind, 4) ** 2 * (i / POINTS) * Math.sin(this.time * 11 - Math.floor(i / ACROSS) * 1.2 + (i % ACROSS) * 0.9);
      v[i].addScaledVector(near, -Math.min(1, DRAG * wind * dt)).addScaledVector(this.normals[i], wave * dt);
      at.subVectors(guide[i], was[i]).divideScalar(dt).sub(v[i]);
      v[i].addScaledVector(at, CALM * dt).addScaledVector(at.subVectors(guide[i], p[i]), HOME * dt);
      v[i].y -= GRAVITY * dt;
      v[i].clampLength(0, FASTEST);
      p[i].addScaledVector(v[i], dt);
    }
    for (let pass = 0; pass < passes; pass++) for (let i = ACROSS; i < POINTS; i++) {
      const l = this.lengths[i], column = i % ACROSS;
      this.reach(i, i - ACROSS, l.down * 0.5, l.down, 1);
      if (i >= 2 * ACROSS) { const both = l.down + this.lengths[i - ACROSS].down; this.reach(i, i - 2 * ACROSS, both * BEND, both, 0.6); }
      if (column) { this.reach(i, i - 1, l.across * GATHERED, l.across * OPEN, 0.8); this.unfold(i); this.reach(i, i - ACROSS - 1, l.slant * 0.8, l.slant * 1.15, 0.4); }
      if (column < ACROSS - 1) this.reach(i, i - ACROSS + 1, l.other * 0.8, l.other * 1.15, 0.4);
      this.hold(i, NOBODY);
    }
    for (let i = ACROSS; i < POINTS; i++) {
      const up = p[i - ACROSS], long = this.lengths[i].down, d = edge.subVectors(p[i], up).length();
      if (d > long) p[i].copy(up).addScaledVector(edge, long / d);
      this.hold(i, legs);
      v[i].subVectors(p[i], before[i]).divideScalar(dt);
    }
  }

  update(dt: number, h: Hang, place: Place | null): void {
    this.lead(h);
    const now = place ? { x: place.position.x, y: place.position.y, z: place.position.z, yaw: place.rotation.y } : null, from = this.last;
    this.last = now;
    const gone = new Vector3();
    let yaw = 0;
    if (now && from) {
      yaw = Math.atan2(Math.sin(now.yaw - from.yaw), Math.cos(now.yaw - from.yaw));
      gone.set(now.x - from.x, now.y - from.y, now.z - from.z);
      if (gone.length() > 0.3 + dt * 8) this.fresh = true;
      gone.applyAxisAngle(at.set(0, 1, 0), -from.yaw);
    }
    if (this.fresh || h.sit > 0.99) this.settle();
    else if (dt > 0) {
      const steps = clamp(Math.ceil(dt * (this.simple ? 60 : 120) - 0.01), 1, 10), each = Math.min(dt, 0.1) / steps;
      gone.divideScalar(steps);
      for (let k = 0; k < steps; k++) this.step(each, this.simple ? 1 : 3, 1 / (steps - k), gone, yaw / steps, h.legs);
    }
    const { shown } = this;
    for (let i = 0; i < POINTS; i++) shown[i].copy(this.p[i]).lerp(this.goal[i], h.sit);
    for (let i = ACROSS; i < POINTS; i++) {
      const bone = this.rig.bone(capeBone(Math.floor(i / ACROSS), i % ACROSS));
      bone.position.copy(shown[i]);
      this.frame(shown, i, bone.quaternion).multiply(this.untwist[i]);
      if (h.sit > 0) bone.quaternion.slerp(turn.setFromAxisAngle(X, h.back[0]).premultiply(chestTurn).multiply(h.low[0]), h.sit);
      bone.scale.y = h.tall;
    }
  }
}
