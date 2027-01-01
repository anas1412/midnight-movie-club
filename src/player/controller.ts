import { Vector3 } from 'three';
import type { Character } from '../characters/character';
import type { Motion } from '../characters/animator';
import type { DanceName } from '../characters/dances';
import { HELD, LASTS, NOD, type Doing, type Emote } from '../characters/emotes';
import type { Hold } from '../characters/holding';
import { DOWN, JUMP, riseAt } from '../characters/jump';
import type { Touch } from '../characters/tail';
import type { Input } from '../core/input';
import { angleDelta, clamp, damp, lerp } from '../core/math';
import { backed, PANELLING, pushApart, pushOut, type Bounds, type Box } from '../world/colliders';
import type { FollowCamera } from './camera';
import type { Hands } from '../characters/hands';
import { wayRound, type Spot } from './route';
import { nearestFreeSeat, standPoint, type Seat } from './seats';

export const WALK = 1.15, RUN = 3.4;
const TIP = 0.06;
const FOLLOW = 0.35;
const ASTERN = 1.8, SIDLE = 0.6;
const BEHIND = 0.07;

export interface Level {
  boxes: readonly Box[]; bounds: Bounds; seats: Seat[];
  height?: (x: number, z: number) => number;
  tailBoxes?: readonly Box[];
  view?: { boxes: readonly Box[]; bounds: Bounds };
}
const eye = new Vector3();
const one: Box[] = [];
const REST = { x: 0, z: 0 };
const RISING = 0.45, SHUFFLE = 0.5;

export class Player {
  x: number; z: number; yaw: number;
  seat: Seat | null = null;
  present = false;
  private spawn: { x: number; z: number; yaw: number };
  others: Player[] = [];
  remote: { x: number; z: number; yaw: number; gazeYaw: number; gazePitch: number; y: number; jump?: number; emote?: Doing } | null = null;
  talking = 0;
  still = false;
  facing: number | null = null;
  active = false;
  private speed = 0;
  private going: { seat: Seat | null; yaw: number; way: Spot[]; left: number; sidling?: boolean } | null = null;
  private rising = 0;
  private riseTo = { x: 0, z: 0 };
  private leap: number | null = null;
  private launch = 0;
  private heading = { x: 0, z: 0 };
  private heard: number | undefined;
  private doing: Doing | null = null;
  private until = 0;
  private seen: Doing | undefined;
  private stale = 0;
  began: ((what: Emote) => void) | null = null;
  rhythm: (() => number) | null = null;
  private motion: Motion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 };

  constructor(
    public character: Character, private input: Input, private view: FollowCamera,
    private boxes: readonly Box[], private bounds: Bounds, private seats: Seat[],
    spawn: { x: number; z: number; yaw: number },
  ) {
    this.spawn = spawn;
    this.tailBoxes = boxes;
    this.x = spawn.x; this.z = spawn.z; this.yaw = spawn.yaw;
  }

  private placed = false;

  hear(remote: NonNullable<Player['remote']>): void {
    if (!this.placed) { this.x = remote.x; this.z = remote.z; this.yaw = remote.yaw; this.floor = remote.y; }
    this.placed = true;
    this.remote = remote;
  }

  standInFor(other: Player): void {
    this.standAt(other.x, other.z, other.yaw);
    this.placed = other.placed;
  }

  setPresent(present: boolean): void {
    if (this.present === present) return;
    this.present = present;
    this.character.group.visible = present;
    if (present) return;
    this.character.leaveCard();
    this.setSeat(null);
    this.hold = null;
    this.remote = null; this.placed = false; this.leap = null; this.heard = undefined; this.doing = null; this.seen = undefined;
    this.speed = 0; this.rising = 0;
    this.x = this.spawn.x; this.z = this.spawn.z; this.yaw = this.spawn.yaw;
  }

  change(into: Character): void {
    into.stepped = this.character.stepped;
    into.group.visible = this.character.group.visible;
    into.group.position.copy(this.character.group.position); into.group.rotation.copy(this.character.group.rotation);
    this.character = into;
  }

  standAt(x: number, z: number, yaw: number): void {
    this.setSeat(null);
    this.remote = null; this.going = null; this.leap = null; this.doing = null; this.seen = undefined;
    this.speed = 0; this.rising = 0;
    this.x = x; this.z = z; this.yaw = yaw;
  }

  floor = 0;

  setLevel(level: Level): void {
    this.going = null;
    this.boxes = level.boxes; this.bounds = level.bounds; this.seats = level.seats;
    this.height = level.height ?? null;
    this.tailBoxes = level.tailBoxes ?? level.boxes;
    this.floor = this.height ? this.height(this.x, this.z) : level.bounds.floor ?? 0;
  }
  private height: ((x: number, z: number) => number) | null = null;
  private tailBoxes: readonly Box[] = [];
  crossing: ((from: { x: number; z: number }, to: { x: number; z: number }) => void) | null = null;
  tailOver: ((x: number, z: number, yaw: number, floor: number) => number) | null = null;
  private tailLift = 0;
  tread: ((x: number, z: number, floor: number) => number) | null = null;
  headroom: ((x: number, z: number, floor: number) => number) | null = null;
  private steps = { floor: 0, at: (x: number, z: number): number => this.tread!(x, z, this.floor) };

  private aboveFloor(): number {
    const rise = this.leap === null ? 0 : riseAt(this.leap);
    return rise && this.headroom ? Math.min(rise, Math.max(0, this.headroom(this.x, this.z, this.floor) - this.character.height)) : rise;
  }

  takeControl(): void {
    this.active = true;
    this.view.yaw = this.yaw + Math.PI;
    this.view.snap();
  }

  setSeat(seat: Seat | null): void {
    if (this.seat === seat) return;
    if (this.seat) this.seat.occupant = null;
    if (seat) seat.occupant = this.character.name;
    else if (this.remote) this.rising = RISING;
    this.seat = seat;
  }

  get gaze(): { yaw: number; pitch: number } {
    return { yaw: this.motion.gazeYaw, pitch: this.motion.gazePitch };
  }

  get jumping(): number | null {
    return this.leap;
  }

  get aloft(): boolean {
    return this.leap !== null && this.leap < DOWN;
  }

  jump(): void {
    if (!this.active || this.still || this.seat || this.going || this.rising > 0 || this.leap !== null) return;
    this.leap = 0;
    this.launch = this.speed;
    this.doing = null;
  }

  hold: Hold | null = null;
  hands: Hands | null = null;

  get emoting(): Doing | null {
    return this.doing;
  }

  private get pointing(): boolean { return this.doing?.what === 'point'; }

  settle(): void { this.doing = null; }

  private get moving(): boolean {
    const a = this.still || this.seat ? REST : this.input.axis();
    return a.x !== 0 || a.z !== 0 || this.going !== null || this.rising > 0 || this.leap !== null;
  }

  emote(what: Emote, dance?: DanceName): void {
    if (!this.active || !this.present || this.moving || (what === 'dance' && this.seat)) return;
    if (this.doing?.what === what) {
      if (what === 'dance') this.doing.dance = dance;
      if (HELD.has(what)) this.until = this.doing.t + LASTS[what];
      return;
    }
    this.doing = { what, t: 0, dance };
    this.until = LASTS[what];
    this.began?.(what);
  }

  private emoteOn(dt: number): void {
    const far = this.remote;
    if (this.doing) this.doing.t += dt;
    if (!far) {
      if (this.doing && (this.moving || (this.doing.t >= this.until && !(this.active && HELD.has(this.doing.what) && this.input.isHeld(this.doing.what))))) this.doing = null;
      return;
    }
    const e = far.emote, was = this.seen;
    if (e && (!was || was.what !== e.what || e.t < was.t)) { this.doing = { what: e.what, t: Math.max(0, e.t - BEHIND), dance: e.dance }; this.began?.(e.what); }
    else if (e?.what === 'dance' && was && e.t > was.t && !this.doing) this.doing = { what: e.what, t: e.t, dance: e.dance };
    else if (e && this.doing?.what === e.what) this.doing.dance = e.dance;
    this.stale = e && was && e.t === was.t ? this.stale + dt : 0;
    this.seen = e;
    if (this.doing && (!e || (HELD.has(e.what) || e.what === 'dance' ? this.stale > 1 : this.doing.t >= LASTS[e.what]))) this.doing = null;
  }

  land(): void {
    this.leap = null;
  }

  sitOn(seat: Seat): void {
    this.setSeat(seat);
    this.x = seat.x; this.z = seat.z; this.yaw = seat.yaw;
  }

  seatInReach(): Seat | null {
    return this.seat || this.going ? null : nearestFreeSeat(this.seats, this.x, this.z);
  }

  private footprint(): { x: number; z: number; r: number }[] {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), at = (d: number, r: number): { x: number; z: number; r: number } => ({ x: this.x + fx * d, z: this.z + fz * d, r });
    if (this.seat) return [at(this.seat.front + 0.1, 0.16)];
    return [at(0, this.character.radius)];
  }

  private nearBoxes: Box[] = [];
  private nearPeople: { x: number; z: number; r: number }[] = [];
  private touching: Touch = (x, y, z, r) => {
    const up = y + this.off, s = Math.sin(this.yaw), c = Math.cos(this.yaw), px = this.x + x * c + z * s, pz = this.z - x * s + z * c, p = { x: px, z: pz };
    for (const b of this.nearBoxes) if (b.height > up - r) { one[0] = b; pushOut(p, r, one, this.bounds); }
    if (!this.nearBoxes.length) pushOut(p, r, [], this.bounds);
    pushApart(p, r, this.nearPeople);
    return Math.hypot(p.x - px, p.z - pz);
  };
  private off = 0;
  private tailRoom(): Touch | null {
    const { x, z, bounds: b } = this, far = this.character.tailReach + 0.1;
    if (this.seat || (!this.height && this.remote && Math.abs(this.floor - (b.floor ?? 0)) > 0.05)) return null;
    this.nearBoxes = this.tailBoxes.filter((o) => o.maxX > x - far && o.minX < x + far && o.maxZ > z - far && o.minZ < z + far).map((o) => backed(o, x, z));
    this.nearPeople = this.around().filter((o) => Math.hypot(o.x - x, o.z - z) < far + o.r);
    const wall = Math.abs(x - (b.x ?? 0)) > b.halfWidth - far - PANELLING || Math.abs(z - (b.z ?? 0)) > b.halfDepth - far - PANELLING;
    return wall || this.nearBoxes.length || this.nearPeople.length ? this.touching : null;
  }

  private walkToSeat(dt: number): void {
    const g = this.going!, next = g.way[0];
    g.left -= dt;
    if (g.left < 0 || g.seat?.occupant) { this.going = null; return; }
    if (!next) {
      const turn = angleDelta(this.yaw, g.yaw);
      this.yaw += turn * damp(11, dt);
      this.speed = lerp(this.speed, 0, damp(12, dt));
      if (Math.abs(turn) < (g.seat ? 0.35 : 0.06)) { if (g.seat) this.setSeat(g.seat); this.going = null; }
      return;
    }
    const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.07) { g.way.shift(); return; }
    this.yaw += angleDelta(this.yaw, g.sidling ? g.yaw : Math.atan2(dx, dz)) * damp(11, dt);
    this.speed = lerp(this.speed, WALK * 1.25, damp(8, dt));
    const step = Math.min(d, this.speed * dt), p = { x: this.x + (dx / d) * step, z: this.z + (dz / d) * step };
    pushApart(p, this.character.radius, this.around());
    pushOut(p, this.character.radius, this.boxes, this.bounds);
    this.x = p.x; this.z = p.z;
  }

  private around(): { x: number; z: number; r: number }[] {
    return this.others.filter((o) => o.present && Math.abs(o.floor - this.floor) < 1).flatMap((o) => o.footprint());
  }

  interact(): void {
    if (this.going) { this.going = null; return; }
    if (this.seat) {
      this.riseTo = standPoint(this.seat);
      this.rising = RISING;
      this.seat.occupant = null;
      this.seat = null;
      return;
    }
    const seat = this.seatInReach();
    if (!seat) return;
    const way = this.wayTo(standPoint(seat, 0.95));
    this.rising = 0;
    if (way) this.going = { seat, yaw: seat.yaw, way, left: 9 };
  }
  private wayTo(to: Spot): Spot[] | null {
    const r = this.character.radius, b = this.bounds, w = b.halfWidth - r - PANELLING, d = b.halfDepth - r - PANELLING;
    return wayRound(this, to, r, this.boxes, (p) => Math.abs(p.x - (b.x ?? 0)) <= w && Math.abs(p.z - (b.z ?? 0)) <= d, 9);
  }

  stepTo(to: { x: number; z: number; yaw: number }, sidling = false): void {
    if (this.seat) return;
    this.rising = 0;
    this.going = { seat: null, yaw: to.yaw, way: this.wayTo(to) ?? [], left: 4, sidling };
  }
  get underWay(): boolean { return this.going !== null; }

  private keepClear(p: Spot, dt: number): void {
    const r = this.character.radius, nose = this.character.noseReach;
    pushOut(p, r, this.boxes, this.bounds);
    if (nose <= r + TIP) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tall = this.boxes.filter((b) => b.height > this.character.height * 0.75).map((b) => backed(b, p.x, p.z));
    const tx = p.x + fx * (nose - TIP), tz = p.z + fz * (nose - TIP), t = { x: tx, z: tz };
    pushOut(t, TIP, tall, this.bounds);
    const dx = t.x - tx, dz = t.z - tz, shove = Math.hypot(dx, dz), k = Math.min(1, (WALK * dt) / Math.max(shove, 1e-6));
    p.x += dx * k; p.z += dz * k;
    pushOut(p, r, this.boxes, this.bounds);
  }

  update(dt: number, watch?: Vector3): void {
    if (!this.present) return;
    const before = this.yaw, from = { x: this.x, z: this.z };
    const far = this.remote;
    if (this.leap !== null && ((this.leap += dt) >= JUMP || this.seat)) this.leap = null;
    if (far) {
      if (far.jump !== undefined && (this.heard === undefined || far.jump < this.heard) && !this.seat) this.leap = Math.max(0, far.jump - BEHIND);
      this.heard = far.jump;
    }
    this.emoteOn(dt);
    this.off = this.aboveFloor();
    if (far) this.floor = Math.abs(far.y - this.floor) > 1 ? far.y : lerp(this.floor, far.y, damp(12, dt));
    if (far && !this.seat) {
      const k = damp(12, dt), dx = (far.x - this.x) * k, dz = (far.z - this.z) * k;
      this.x += dx;
      this.z += dz;
      this.yaw += angleDelta(this.yaw, far.yaw) * k;
      if (this.rising > 0) { this.rising -= dt; this.speed = SHUFFLE; }
      else if (dt > 0) this.speed = lerp(this.speed, Math.min(Math.hypot(dx, dz) / dt, RUN * 1.5), damp(10, dt));
    } else if (this.seat) {
      const k = damp(9, dt);
      this.x = lerp(this.x, this.seat.x, k);
      this.z = lerp(this.z, this.seat.z, k);
      this.yaw += angleDelta(this.yaw, this.seat.yaw) * k;
      this.speed = 0;
    } else if (this.rising > 0) {
      this.rising -= dt;
      const k = damp(8, dt);
      this.x = lerp(this.x, this.riseTo.x, k);
      this.z = lerp(this.z, this.riseTo.z, k);
      this.speed = SHUFFLE;
    } else if (this.going && !(this.active && !this.still && Object.values(this.input.axis()).some(Boolean))) this.walkToSeat(dt);
    else {
      this.going = null;
      const a = this.active && !this.still ? this.input.axis() : REST, len = Math.hypot(a.x, a.z);
      let goal = 0;
      if (len > 0 || (this.aloft && this.launch > 0.05)) {
        if (len > 0) {
          const sy = Math.sin(this.view.yaw), cy = Math.cos(this.view.yaw);
          this.heading.x = (-sy * a.z + cy * a.x) / len; this.heading.z = (-cy * a.z - sy * a.x) / len;
          const way = Math.atan2(this.heading.x, this.heading.z);
          this.yaw += angleDelta(this.yaw, this.view.firstPerson ? this.bearing(way) : way) * damp(11, dt);
        }
        const { x: wx, z: wz } = this.heading;
        goal = this.aloft ? Math.max(this.launch, len > 0 ? WALK : 0) : this.input.isHeld('run') ? RUN : WALK;
        this.speed = lerp(this.speed, goal, damp(8, dt));
        const p = { x: this.x + wx * this.speed * dt, z: this.z + wz * this.speed * dt };
        pushApart(p, this.character.radius, this.around());
        this.crossing?.({ x: this.x, z: this.z }, p);
        this.keepClear(p, dt);
        if (dt > 0) this.speed = Math.min(this.speed, Math.hypot(p.x - this.x, p.z - this.z) / dt + 0.15);
        this.x = p.x; this.z = p.z;
      } else {
        this.speed = lerp(this.speed, 0, damp(10, dt));
        const to = this.facing ?? (this.pointing || (this.view.firstPerson && !this.still && !this.doing) ? this.view.yaw + Math.PI : null);
        if (this.active && to !== null) {
          this.yaw += angleDelta(this.yaw, to) * damp(8, dt);
          const p = { x: this.x, z: this.z };
          this.keepClear(p, dt);
          this.x = p.x; this.z = p.z;
        }
      }
    }

    const m = this.motion;
    m.speed = this.speed;
    const over = (this.x - from.x) * Math.sin(this.yaw) + (this.z - from.z) * Math.cos(this.yaw), gone = Math.hypot(this.x - from.x, this.z - from.z);
    if (gone > 1e-4) m.back = !this.seat && over < gone * -0.3;
    m.turn = clamp(angleDelta(before, this.yaw) / Math.max(dt, 1e-4), -6, 6);
    m.seated = this.seat !== null;
    m.talking = this.talking;
    m.jump = this.leap;
    m.emote = this.doing;
    m.beat = this.rhythm?.() ?? 0;
    m.hold = this.hold;
    m.hands = this.hands;
    if (this.height && !far) this.floor = this.height(this.x, this.z);
    this.off = this.aboveFloor();
    this.steps.floor = this.floor;
    m.tread = this.tread && this.steps;
    const lift = this.tailOver && !this.seat ? this.tailOver(this.x, this.z, this.yaw, this.floor) : 0;
    this.tailLift = lerp(this.tailLift, lift, damp(10, dt));
    m.tailLift = this.tailLift;
    m.touch = this.tailRoom();
    if (this.seat) m.seat = this.seat;
    if (far) {
      m.gazeYaw = far.gazeYaw;
      m.gazePitch = far.gazePitch;
    } else if (this.active) {
      const turn = angleDelta(this.yaw, this.view.yaw + Math.PI);
      const reach = this.pointing ? 1 : 1 - clamp((Math.abs(turn) - 1.3) / 0.9, 0, 1);
      m.gazeYaw = turn * reach;
      m.gazePitch = this.view.pitch * NOD * reach;
    } else if (watch) {
      const dx = watch.x - this.x, dz = watch.z - this.z;
      m.gazeYaw = angleDelta(this.yaw, Math.atan2(dx, dz));
      m.gazePitch = 0;
    }
    this.character.place(this.x, this.z, this.yaw, this.floor + this.off);
    this.character.update(dt, m);
    this.character.group.visible = this.active || this.placed;
    if (!this.active) return;
    this.character.anchor(eye);
    if (this.view.firstPerson) { eye.x += Math.sin(this.yaw) * this.character.brow; eye.z += Math.cos(this.yaw) * this.character.brow; }
    else eye.y -= this.off * (1 - FOLLOW);
    this.view.update(dt, eye);
  }

  private bearing(way: number): number {
    const ahead = this.view.yaw + Math.PI, off = angleDelta(ahead, way), back = Math.abs(off) > ASTERN;
    return ahead + clamp(back ? off - Math.sign(off) * Math.PI : off, -SIDLE, SIDLE);
  }

  eyes(out: Vector3): Vector3 {
    return this.character.eyes(out);
  }
}
