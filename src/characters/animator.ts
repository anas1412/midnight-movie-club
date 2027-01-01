import { Euler, Quaternion, Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math';
import { Cape, capeHem, type Hang, type Leg, type Place } from './cape';
import { Emoter, NOD, type Doing } from './emotes';
import { INDEX, JOINTS } from './grasp';
import { HandsOn, type Hands } from './hands';
import type { Hold, Holder } from './holding';
import type { Face } from './face';
import type { Stance } from './gesture';
import { solveLeg } from './ik';
import { DOWN, leapAt, STILL, type Leap } from './jump';
import { HANG } from './pose';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';
import { capeStand } from './tailoring/garments';
import { soleOf } from './worn';
import { Spring } from './springs';
import { bendTail, giveWay, layTail, tailPath, type Bend, type SeatShape, type TailShape, type Touch } from './tail';

export interface Motion {
  speed: number;
  turn: number;
  seated: boolean;
  seat: SeatShape | null;
  gazeYaw: number;
  gazePitch: number;
  talking: number;
  back?: boolean;
  tailLift?: number;
  touch?: Touch | null;
  jump?: number | null;
  tread?: { floor: number; at: (x: number, z: number) => number } | null;
  emote?: Doing | null;
  hold?: Hold | null;
  hands?: Hands | null;
  beat?: number;
}

const e = new Euler(), q1 = new Quaternion(), q2 = new Quaternion(), qHips = new Quaternion();
const qUpper = new Quaternion(), qLower = new Quaternion(), qFoot = new Quaternion();
const hip = new Vector3(), target = new Vector3(), pole = new Vector3(), v = new Vector3(), knee = new Vector3();
const rot = (x: number, y: number, z: number, out: Quaternion): Quaternion => out.setFromEuler(e.set(x, y, z, 'XYZ'));
const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
const RECLINE = -0.14;
const SETTLED = 0.2;
const DIP = 0.045;
const TIPTOE = 0.6;
const SETTLE = 14, PLANT = 40, SWING = 24, AHEAD = 0.05, LOST = 0.5, NUDGE = 0.015;

export class Animator {
  private time = 0;
  private phase = 0;
  private walk = 0;
  private run = 0;
  private sit = 0;
  private sway = 0;
  private blinkIn = 2;
  private blink = 0;
  private gazeYaw = 0;
  private halfWidth: number;
  private gazePitch = 0;
  private tailLag = new Spring(60, 9);
  private earLag = new Spring(120, 10);
  private bounce = new Spring(90, 8);
  private trail = new Spring(110, 13);
  private wingLag = new Spring(150, 15);
  private leap: Leap = { ...STILL };
  private spun = 0;
  private emoter: Emoter;
  set onClap(fn: (() => void) | null) { this.emoter.onClap = fn; }
  set onLaugh(fn: ((on: boolean) => void) | null) { this.emoter.onLaugh = fn; }
  private lead: 1 | -1 = 1;

  constructor(private rig: Rig, private spec: CharacterSpec, private face: Face, private tail: TailShape | null = null, private tailReach = 0, private holder: Holder | null = null) {
    this.halfWidth = rig.rest('armL').x * 1.42;
    this.foot = soleOf(spec);
    this.emoter = new Emoter(spec, rig);
    const shin = spec.body.find((p) => p.bone === 'shinL' && p.radii)?.radii;
    if (spec.wear.cape) { const r = spec.body.find((p) => p.name === 'armL')!.radii![0]; this.cape = { behind: capeStand(r), r: r + 0.03 }; this.cloth = new Cape(rig, capeHem(spec.legs.ankle, spec.legs.shin), rig.rest('thighL').y);
      const of = (name: string): readonly [number, number] => spec.body.find((p) => p.name === name)!.radii!, thigh = of('thighL'), calf = of('shinL');
      this.legs = ['L', 'R'].map((s) => ({ s, hip: new Vector3(), knee: new Vector3(), ankle: new Vector3(), r: [thigh[0], calf[0], calf[1]] as const }));
    }
    if (rig.has('skirtL') && shin) this.skirt = { behind: -spec.body.find((p) => p.name === 'hips')!.min[2], calf: shin, thigh: spec.body.find((p) => p.name === 'thighL')!.radii![0] };
  }

  private foot: { y: number; z: number; r: number }[];

  private footing: [number, number] = [NaN, NaN];
  private nudge: [number, number] = [0, 0];
  private step = 0;
  get raised(): number { return this.step; }

  private tread(dt: number, m: Motion, place: Place, soles: readonly { x: number; z: number; swings: boolean }[]): void {
    const { floor, at } = m.tread!, { x, z } = place.position, s = Math.sin(place.rotation.y), c = Math.cos(place.rotation.y);
    const under = (lx: number, lz: number): number => at(x + lx * c + lz * s, z - lx * s + lz * c);
    const heel = Math.min(...this.foot.map((p) => p.z)), toe = Math.max(...this.foot.map((p) => p.z));
    soles.forEach((p, i) => {
      const y = Math.max(under(p.x, p.z), under(p.x, p.z + toe * 0.66), p.swings ? under(p.x, p.z + toe + AHEAD) : -Infinity), was = this.footing[i];
      this.footing[i] = Math.abs(y - was) < LOST ? lerp(was, y, damp(p.swings ? SWING : PLANT, dt)) : y;
      let by = 0;
      if (!p.swings) for (const way of [-1, 1]) while (Math.abs(by) < toe * 0.5 && under(p.x, p.z + by + (way < 0 ? toe : heel)) > y + 0.01) by += way * NUDGE;
      this.nudge[i] = lerp(this.nudge[i], by, damp(SETTLE, dt));
    });
    this.step = lerp(this.step, Math.min(...this.footing) - floor, damp(SETTLE, dt));
  }

  private toeDrop(tip: number): number {
    let low = 0;
    for (const p of this.foot) low = Math.max(low, p.r - (p.y * Math.cos(tip) - p.z * Math.sin(tip)) - this.spec.legs.ankle);
    return low;
  }

  private placed(side: 1 | -1, at: Stance['feet'][0]): Vector3 {
    const { legs } = this.spec;
    return v.set(side * legs.hipWidth + at.x, legs.ankle + at.y + this.toeDrop(at.pitch), at.z);
  }

  private stand(d: Stance, k: number, hips: Vector3): void {
    const { legs } = this.spec, long = legs.thigh + legs.shin - 0.004;
    hips.x += d.x * k; hips.y += d.y * k; hips.z += d.z * k;
    for (const side of [1, -1] as const) {
      const at = d.feet[side === 1 ? 0 : 1], ankle = this.placed(side, at);
      hip.copy(this.rig.rest(`thigh${side === 1 ? 'L' : 'R'}`)).sub(this.rig.rest('hips')).applyQuaternion(qHips);
      const far = Math.hypot(ankle.x - hip.x - hips.x, ankle.z - hip.z - hips.z), most = ankle.y + Math.sqrt(Math.max(0, long * long - far * far)) - hip.y;
      hips.y = Math.min(hips.y, lerp(hips.y, most + at.y * 3, k));
    }
  }

  private skirt: { behind: number; calf: [number, number]; thigh: number } | null = null;

  private push(s: { behind: number; calf: [number, number] }, thigh: number, shin: number): number {
    let most = 0;
    knee.set(0, -thigh, 0).applyQuaternion(qUpper);
    for (let i = 0; i <= 4; i++) {
      const k = i / 4, r = lerp(s.calf[0], s.calf[1], k) + 0.01;
      v.set(0, -shin * k, 0).applyQuaternion(qLower).add(knee).applyQuaternion(q1.copy(qHips).invert());
      most = Math.max(most, Math.atan2(r - v.z, -v.y) - Math.atan2(s.behind, -v.y));
    }
    return most;
  }

  private cape: { behind: number; r: number } | null = null;
  private flung = [0, 0, 0];
  private cloth: Cape | null = null;
  private hang: Hang = { back: [0, 0, 0], low: [new Quaternion(), new Quaternion(), new Quaternion()], tall: 1, sit: 0, legs: [] };
  set plainCape(on: boolean) { if (this.cloth) this.cloth.simple = on; }

  private pushed(c: { behind: number; r: number }, s: 'L' | 'R'): number {
    const { rig } = this, shoulder = rig.rest(`arm${s}`), at = knee.set(0, 0, 0), turn = q1.identity();
    let most = 0;
    for (const [bone, next] of [['arm', 'fore'], ['fore', 'hand'], ['hand', null]] as const) {
      turn.multiply(rig.bone(`${bone}${s}`).quaternion);
      const from = rig.rest(`${bone}${s}`);
      if (next) v.copy(rig.rest(`${next}${s}`)).sub(from); else v.copy(from).sub(shoulder).setLength(0.1);
      at.add(v.applyQuaternion(turn));
      most = Math.max(most, (Math.atan2(-at.z, -at.y) + Math.asin(clamp((c.r - c.behind) / Math.hypot(at.y, at.z), -1, 1))) * smoothstep(0.05, -0.02, at.y));
    }
    return Math.min(most, 1.1);
  }

  private legs: (Leg & { s: string })[] = [];
  private stride(): Leg[] {
    const { rig } = this, hips = rig.bone('hips');
    for (const leg of this.legs) {
      const { s } = leg, upper = rig.bone(`thigh${s}`), lower = rig.bone(`shin${s}`);
      qUpper.copy(hips.quaternion);
      leg.hip.copy(upper.position).applyQuaternion(qUpper).add(hips.position);
      leg.knee.copy(lower.position).applyQuaternion(qUpper.multiply(upper.quaternion)).add(leg.hip);
      leg.ankle.copy(rig.bone(`foot${s}`).position).applyQuaternion(qUpper.multiply(lower.quaternion)).add(leg.knee);
    }
    return this.legs;
  }

  private draw(k: number): void {
    const { rig } = this, { thigh } = this.spec.legs;
    const ahead = (q: Quaternion): number => { v.set(0, -1, 0).applyQuaternion(q); return Math.atan2(v.z, -v.y); };
    const l = ahead(rig.bone('thighL').quaternion), r = ahead(rig.bone('thighR').quaternion);
    const [first, last] = l > r ? ['L', 'R'] : ['R', 'L'], pull = 0.55 * smoothstep(0.35, 0.95, Math.abs(l - r)) * k;
    for (const s of ['L', 'R']) {
      const upper = rig.bone(`thigh${s}`).quaternion, lap = rig.bone(`lap${s}`), drape = rig.bone(`drape${s}`);
      if (s === last) lap.quaternion.copy(q1.copy(upper).invert()).multiply(q2.copy(upper).slerp(rig.bone(`thigh${first}`).quaternion, pull));
      qLower.copy(upper).multiply(rig.bone(`shin${s}`).quaternion);
      knee.set(0, -thigh, 0).applyQuaternion(q2.copy(upper).multiply(lap.quaternion)).sub(v.set(0, -thigh, 0).applyQuaternion(upper));
      const back = -ahead(qLower), down = back > 0.25 ? (1 - 0.25 / back) * k : 0;
      q1.copy(qLower).invert();
      drape.position.add(knee.applyQuaternion(q1));
      drape.quaternion.copy(q1).multiply(qLower.slerp(q2.identity(), down));
    }
  }

  private table: HandsOn | null = null;
  private wayTo: Bend = { root: 0, joint: 0 };
  private way: Bend = { root: 0, joint: 0 };
  private rethink = 0;

  private laidFor: SeatShape | null = null;
  private laid: Quaternion[] = [];

  private lay(seat: SeatShape, hipsY: number): void {
    const { rig } = this, t = this.tail!;
    this.laid = t.rest.map(() => new Quaternion());
    rot(RECLINE, 0, 0, q1);
    if (t.stiff) {
      this.laid[0].setFromUnitVectors(t.rest[0], v.set(0, 1, -0.06).normalize().applyQuaternion(q2.copy(q1).invert()));
      return;
    }
    const base = rig.rest('tail0').clone().sub(rig.rest('hips')).applyQuaternion(q1);
    base.y += hipsY;
    const joints = layTail(tailPath(base, seat, t), t.lengths, Array.from({ length: t.lengths.length + 1 }, () => new Vector3()));
    bendTail(joints, t.rest, q1, this.laid);
  }

  update(dt: number, m: Motion, place: Place | null = null): void {
    const { rig, spec } = this;
    this.time += dt;
    const t = this.time;
    this.walk = lerp(this.walk, clamp(m.speed / 0.9, 0, 1), damp(9, dt));
    this.sit = lerp(this.sit, m.seated ? 1 : 0, damp(7, dt));
    const jump = m.jump ?? null, j = jump === null || m.seated ? Object.assign(this.leap, STILL) : leapAt(jump, this.leap);
    const moving = this.walk * (1 - this.sit), walk = moving * (1 - j.air), sit = this.sit * this.sit * (3 - 2 * this.sit);
    this.run = lerp(this.run, smoothstep(1.5, 3, m.speed), damp(9, dt));
    const run = this.run * walk;
    const step = spec.legs.step ?? 1, stride = step * lerp(0.12 + 0.07 * m.speed, 0.15 + 0.2 * (spec.legs.thigh + spec.legs.shin), run), duty = lerp(0.5, 0.38, run);
    const pace = (TAU * duty * m.speed) / (2 * stride);
    this.phase = (((this.phase + dt * pace * (m.back ? -1 : 1)) % TAU) + TAU) % TAU;
    if (jump !== null && jump < DOWN) {
      if (!j.air) this.lead = Math.cos(this.phase - Math.PI * (0.5 - duty)) >= 0 ? 1 : -1;
      else if (j.drift < 0) this.phase = (((Math.PI * (0.5 - duty) - (this.lead === 1 ? 0 : Math.PI) - (DOWN - jump) * pace) % TAU) + TAU) % TAU;
    }
    const ph = this.phase, breath = Math.sin(t * 1.7);

    const held = this.holder?.update(dt, m.hold ?? null, m.seated) ?? null, hk = held?.k ?? 0, h = held?.g;
    const act = this.emoter.update(dt, m.emote ?? null, m.seated, m.beat, { yaw: m.gazeYaw, pitch: m.gazePitch / NOD, left: !held, sight: this.holder?.sight ?? null }), k = act?.k ?? 0, g = act?.g, dance = g?.body ?? null;

    if (this.holder && m.hands) this.table ??= new HandsOn(rig, this.holder.reach);
    const rest = rig.rest('hips');
    const legs = spec.legs, long = legs.thigh + legs.shin, sink = (j.bend * (0.22 - moving * 0.08) - j.wind * moving * 0.07) * long, tiptoe = j.toes ? this.toeDrop(j.toes * TIPTOE) : 0;
    const standY = rest.y - step * (walk * 0.025 - (walk * 0.02 + run * 0.02) * Math.cos(2 * ph)) + 0.003 * breath - sink + tiptoe;
    const sitY = (m.seat?.y ?? 0) + spec.seatRise + (rest.y - rig.rest('thighL').y);
    const hips = rig.bone('hips'), down = TAU * duty, treads = m.tread && place && !m.seated ? m.tread : null;
    const stepping = ([1, -1] as const).map((side) => {
      const f = (ph + (side === 1 ? 0 : Math.PI) + TAU - Math.PI * (0.5 - duty)) % TAU, u = (f - down) / (TAU - down);
      return f < down
        ? { x: side * legs.hipWidth, z: stride * (1 - (2 * f) / down) * walk, lift: 0, pitch: 0, swings: false }
        : { x: side * legs.hipWidth, z: -stride * Math.cos(Math.PI * u) * walk, lift: Math.sin(Math.PI * u) * step * (0.05 + 0.03 * m.speed), pitch: step * (0.45 + 0.35 * run) * Math.sin(TAU * u), swings: walk > 0.1 };
    });
    if (treads) this.tread(dt, m, place!, dance ? stepping.map(() => ({ x: 0, z: 0, swings: false })) : stepping);
    else { this.step = lerp(this.step, 0, damp(SETTLE, dt)); this.footing[0] = this.footing[1] = NaN; this.nudge[0] = this.nudge[1] = 0; }
    hips.position.set(walk * 0.014 * Math.sin(ph), lerp(standY, sitY, sit) + this.step * (1 - sit), 0);
    const fold = j.bend * 0.3 + j.air * (0.08 + moving * 0.1);
    rot(RECLINE * sit + walk * 0.07 + run * 0.13 + fold + (dance ? dance.pitch * k : 0), walk * 0.1 * Math.sin(ph) + (dance ? dance.yaw * k : 0), walk * 0.04 * Math.cos(ph) + (dance ? dance.roll * k : 0), qHips);
    if (dance) this.stand(dance, k, hips.position);
    hips.quaternion.copy(qHips);
    rot(0.02 * breath + sit * 0.06 + j.bend * 0.1 + (g ? g.spine.x * k : 0) + (h ? h.spine.x * hk : 0) + (this.table?.lean ?? 0), (g ? g.spine.y * k : 0) + (h ? h.spine.y * hk : 0), g ? g.spine.z * k : 0, rig.bone('spine').quaternion);
    rot(0.015 * breath + sit * 0.06 + (g ? g.chest.x * k : 0), -walk * 0.16 * Math.sin(ph) + (g ? g.chest.y * k : 0), (g ? g.chest.z * k : 0) + (h ? h.chest.z * hk : 0), rig.bone('chest').quaternion);

    this.gazeYaw = lerp(this.gazeYaw, clamp(m.gazeYaw, -1.1, 1.1), damp(5, dt));
    this.gazePitch = lerp(this.gazePitch, clamp(m.gazePitch, -0.45, 0.5), damp(5, dt));
    const nod = m.talking * 0.07 * Math.sin(t * 11) * Math.sin(t * 3.1);
    rot(this.gazePitch * 0.35 - fold * 0.5 + (g ? g.head.x * k * 0.4 : 0) + (h ? h.head.x * hk * 0.4 : 0), this.gazeYaw * 0.4, 0, rig.bone('neck').quaternion);
    rot(this.gazePitch * 0.5 + nod - walk * 0.04 - run * 0.1 - fold * 0.3 + (g ? g.head.x * k * 0.6 : 0) + (h ? h.head.x * hk * 0.6 : 0), this.gazeYaw * 0.45 + (g ? g.head.y * k : 0) + (h ? h.head.y * hk : 0), (g ? g.head.z * k : 0) + (h ? h.head.z * hk : 0), rig.bone('head').quaternion);
    this.face.setGaze(this.gazeYaw * 0.15, this.gazePitch * 0.15);

    const flick = Math.max(0, Math.sin(t * 0.83 + 2)) ** 24 * 0.35;
    const ear = this.earLag.update(-walk * 0.3 - this.bounce.update(walk * Math.cos(2 * ph), dt) * 0.08 - j.drift * (j.drift > 0 ? 0.45 : 0.25), dt);
    if (rig.has('earL')) {
      const up = g ? g.ears * k : 0;
      rot(ear + up, 0, -flick, rig.bone('earL').quaternion);
      rot(ear + up, 0, flick * 0.4, rig.bone('earR').quaternion);
    }

    for (const side of [1, -1] as const) {
      const s = side === 1 ? 'L' : 'R';
      const tuck = sit * clamp((this.halfWidth - (m.seat?.width ?? 1) + 0.09) / 0.12, 0, 1);
      const swing = side * (0.55 * walk + 0.25 * run) * Math.cos(ph) + 0.02 * Math.sin(t * 1.7 + side) - sit * 0.2 - tuck * 0.28 + j.wind * 0.75 - j.arms * 0.35;
      rot(swing, 0, -side * (HANG.arm - sit * 0.1 + tuck * 0.12 - j.arms * 1.05), rig.bone(`arm${s}`).quaternion);
      const bend = HANG.fore + walk * (0.35 + 0.3 * Math.max(0, -side * Math.cos(ph))) + run * 0.6 + sit * 0.78 + tuck * 0.12 + j.arms * 0.3 + j.wind * 0.2;
      rot(0, -side * bend, 0, rig.bone(`fore${s}`).quaternion);
      rot(0, -side * HANG.hand, 0, rig.bone(`hand${s}`).quaternion);
      for (const n of [...JOINTS, ...INDEX]) rig.bone(`${n}${s}`).quaternion.identity();
      rig.bone(`handIndexTip${s}`).position.set(0, 0, 0);
    }
    if (h) this.emoter.arms(h, hk);
    const dealt = this.table?.update(dt, m.hands ?? null, [!h?.uses[0], !h?.uses[1]]);
    if (dealt) this.emoter.arms(dealt, smoothstep(0, 1, this.table!.weight));
    if (g) this.emoter.arms(g, k, held ? [false, held.free] : undefined);

    const trail = this.trail.update(-j.drift * 0.6, dt);
    let swept = 0;
    for (const side of [1, -1] as const) {
      const s = side === 1 ? 'L' : 'R';
      hip.copy(rig.rest(`thigh${s}`)).sub(rest).applyQuaternion(qHips).add(hips.position);
      const i = side === 1 ? 0 : 1, { z, lift, pitch } = stepping[i];
      target.set(side * legs.hipWidth, legs.ankle + lift * walk + tiptoe, z + this.nudge[i]);
      const front = side === this.lead;
      if (j.air) {
        v.set(side * legs.hipWidth, legs.ankle + long * lerp(front ? 0.27 : 0.21, front ? 0.24 : 0.26, moving), long * lerp(front ? -0.12 : -0.2, front ? 0.42 : -0.52, moving));
        target.lerp(v, j.air);
      }
      const point = j.toes * TIPTOE * (1 - j.air) + j.air * (0.35 + 0.4 * j.drift + (front ? -0.15 : 0.35) * moving);
      const rel = treads ? lerp(this.footing[i] - treads.floor, this.step, j.air) : this.step;
      target.y += rel;
      if (treads && j.air) {
        const yaw = place!.rotation.y, sn = Math.sin(yaw), cs = Math.cos(yaw), { x: px, y: py, z: pz } = place!.position;
        for (const p of this.foot) {
          const lz = target.z + p.z * Math.cos(point) + p.y * Math.sin(point), low = treads.at(px + target.x * cs + lz * sn, pz - target.x * sn + lz * cs) - py + p.r - p.y * Math.cos(point) + p.z * Math.sin(point);
          target.y = Math.max(target.y, low);
        }
      }
      v.set(side * (legs.hipWidth + 0.015), hip.y - 0.045, hip.z + (legs.thigh + legs.shin) * 0.93);
      target.lerp(v, sit);
      pole.set(0, sit, 1);
      const at = dance?.feet[side === 1 ? 0 : 1];
      if (at) {
        target.lerp(this.placed(side, at).setY(v.y + rel), k);
        pole.x = Math.sin(at.turn * k);
      }
      solveLeg(hip, target, pole, legs.thigh, legs.shin, qUpper, qLower);
      rig.bone(`thigh${s}`).quaternion.copy(q1.copy(qHips).invert()).multiply(qUpper);
      rig.bone(`shin${s}`).quaternion.copy(q1.copy(qUpper).invert()).multiply(qLower);
      if (this.skirt) {
        const back = this.push(this.skirt, legs.thigh, legs.shin) + Math.max(0, trail) * 0.4 + j.bend * 0.35;
        swept = Math.max(swept, back);
        rot(back, 0, 0, rig.bone(`skirt${s}`).quaternion).slerp(rig.bone(`thigh${s}`).quaternion, sit);
        rig.bone(`hem${s}`).quaternion.identity().slerp(rig.bone(`shin${s}`).quaternion, sit);
        for (const [name, r] of [['lap', this.skirt.thigh], ['drape', this.skirt.calf[0]]] as const) {
          const bone = rig.bone(`${name}${s}`), flat = (1 - SETTLED) * sit;
          bone.scale.z = 1 - flat; bone.position.set(0, 0, (r + 0.018) * flat); bone.quaternion.identity();
        }
      }
      if (at) qFoot.setFromEuler(e.set(lerp(pitch * walk + point, at.pitch, k), at.turn * k, 0, 'YXZ'));
      else rot(lerp(pitch * walk + point, -1.15, sit), 0, 0, qFoot);
      rig.bone(`foot${s}`).quaternion.copy(q1.copy(qLower).invert()).multiply(qFoot);
    }

    if (this.cape) {
      const hem = capeHem(legs.ankle, legs.shin), top = rig.rest('thighL').y, all = this.flung;
      all[1] = Math.max(this.pushed(this.cape, 'L') * (1 - sit), all[1] * (1 - damp(5, dt)));
      all[2] = Math.max(this.pushed(this.cape, 'R') * (1 - sit), all[2] * (1 - damp(5, dt)));
      all[0] = Math.max(all[1], all[2]) * 0.6;
      const upright = q1.copy(rig.bone('spine').quaternion).multiply(rig.bone('chest').quaternion).invert().multiply(q2.copy(qHips).invert().slerp(qFoot.identity(), 1 - sit)), h = this.hang;
      h.tall = lerp(1, spec.seatRise / (top - hem), sit); h.sit = sit;
      for (const i of [0, 1, 2] as const) {
        const back = Math.max(all[i], all[0] * 0.8);
        h.back[i] = back;
        h.low[i].setFromAxisAngle(ACROSS, -back).multiply(upright).multiply(rot(Math.max(swept, back * 0.4) * (1 - sit), 0, 0, q2));
      }
    }
    if (this.skirt) {
      const mid = rig.bone('between'), flat = (1 - SETTLED) * sit;
      if (dance) this.draw(k);
      mid.quaternion.copy(rig.bone('thighL').quaternion).multiply(rig.bone('lapL').quaternion).slerp(q1.copy(rig.bone('thighR').quaternion).multiply(rig.bone('lapR').quaternion), 0.5);
      mid.scale.z = 1 - flat;
      mid.position.copy(rig.rest('between')).sub(rig.rest('hips')).add(v.set(0, 0, (this.skirt.thigh + 0.018) * flat - DIP * sit).applyQuaternion(mid.quaternion));
    }

    const wag = g ? g.wag * k : 0;
    this.sway += dt * (1.3 + walk * 5 + wag * 7);
    const lag = this.tailLag.update(clamp(-m.turn * 0.16, -0.5, 0.5), dt);
    if (m.seated && m.seat && this.tail && this.laidFor !== m.seat) { this.laidFor = m.seat; this.lay(m.seat, sitY); }
    const shape = this.tail;
    const whip = Math.max(trail, (sink - j.rise) / Math.max(this.tailReach, 0.3));
    if (!shape || !m.touch || m.seated) this.wayTo.root = this.wayTo.joint = 0;
    else if ((this.rethink -= dt) <= 0) { this.rethink = 1 / 15; giveWay(shape, rig.rest('tail0'), this.tailReach, lag * 0.6, m.touch, this.wayTo); }
    this.way.root = lerp(this.way.root, this.wayTo.root, damp(12, dt));
    this.way.joint = lerp(this.way.joint, this.wayTo.joint, damp(12, dt));
    for (let i = 0; i < spec.tailBones; i++) {
      const wave = (0.06 + walk * 0.07 + wag * 0.06) * Math.sin(this.sway - i * 0.75);
      const lift = i === 0 ? (m.tailLift ?? 0) + whip + this.flung[0] : (whip * 0.5) / spec.tailBones;
      if (shape?.stiff) rot(lift - this.way.root, wave + lag * 0.6, 0, q2);
      else rot(lift, wave + lag * 0.6 + (i ? this.way.joint : this.way.root), 0, q2);
      if (this.tail && this.laidFor && sit > 0) {
        rot(i === spec.tailBones - 1 ? 0.07 * Math.max(0, Math.sin(this.sway * 0.8)) : 0, 0, 0, q1);
        q2.slerp(q1.premultiply(this.laid[i]), sit);
      }
      rig.bone(`tail${i}`).quaternion.copy(q2);
    }

    if (rig.has('wingL')) {
      const shut = Math.max(sit, 0), stir = 0.05 * breath * (1 - shut);
      const beat = this.wingLag.update(j.wind * 0.5 - j.drift * 0.5, dt), wide = j.air * 0.45;
      for (const side of [1, -1] as const) {
        const wing = rig.bone(side === 1 ? 'wingL' : 'wingR');
        rot(0, side * ((1 - shut) * (1.0 - wide) + stir), side * (0.12 + beat + (g ? g.wings * k : 0)) * (1 - shut), wing.quaternion);
        wing.scale.set(1 - 0.62 * shut, 1, 1);
      }
    }

    if (dance) {
      this.spun = k < 1 ? this.spun + angleDelta(this.spun, dance.turn) : angleDelta(0, dance.turn);
      hips.position.applyAxisAngle(UP, this.spun * k);
      hips.quaternion.premultiply(q1.setFromAxisAngle(UP, this.spun * k));
    } else this.spun = 0;

    if (this.cloth) {
      this.hang.legs = sit > 0.99 ? [] : this.stride();
      this.cloth.update(dt, this.hang, place);
    }

    this.blinkIn -= dt;
    if (this.blinkIn < -0.2) this.blinkIn = 2 + 3.5 * Math.abs(Math.sin(t * 12.9898));
    const since = -this.blinkIn;
    this.blink = since < 0 ? 0 : since < 0.07 ? since / 0.07 : Math.max(0, 1 - (since - 0.07) / 0.13);
    this.face.setBlink(Math.max(this.blink, g ? g.shut * k : 0));
  }
}
