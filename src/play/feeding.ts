import { Vector3 } from 'three';
import { PullingHands } from '../characters/hands';
import { smoothstep } from '../core/math';
import type { Player } from '../player/controller';
import { TANK } from '../world/games';
import { FEEDER, type Aquarium } from '../world/props/aquarium';
import type { HouseSounds } from '../world/sounds';

export const AT = { hold: 0.32, down: 0.56, food: 0.5, stop: 1.05, go: 0.8, up: 1, end: 1.2 } as const;
const WAITS = 1.5, WALKS = 2.5, FACING = -Math.PI / 2;

export class Appetite {
  static readonly MOST = 4;
  static readonly RECOVERS = 40;
  private full = 0;
  get may(): boolean { return this.full <= Appetite.MOST - 1; }
  feed(): void { this.full = Math.min(Appetite.MOST, this.full + 1); }
  tick(dt: number): void { this.full = Math.max(0, this.full - dt / Appetite.RECOVERS); }
}

export const byTank = (out: Vector3, x: number, y: number, z: number): Vector3 => out.set(TANK.x + z, y, TANK.z - x);
export const standAt = (radius: number): { x: number; z: number; yaw: number } => { const p = byTank(new Vector3(), FEEDER.pull.x - 0.2, 0, FEEDER.front + radius + 0.015); return { x: p.x, z: p.z, yaw: FACING }; };
export const pulledAt = (t: number): number => smoothstep(AT.hold, AT.down, t) * (1 - smoothstep(AT.go, AT.up, t));
export const handleAt = (out: Vector3, k: number): Vector3 => byTank(out, FEEDER.pull.x, FEEDER.pull.y - FEEDER.pull.down * k, FEEDER.rod.z + FEEDER.arm);

export class Feeding {
  readonly appetite = new Appetite();
  private by: Player | null = null;
  private t = 0;
  private late = 0;
  private waits = 0;
  private hands: PullingHands | null = null;
  private spot = new Vector3();

  constructor(private tank: Aquarium, private sounds: HouseSounds, private me: () => Player) {}

  get free(): boolean { return this.by === null; }
  get mine(): boolean { return this.waits > 0 || (this.by !== null && this.by === this.me()); }
  ask(): void { this.waits = WAITS; }

  start(p: Player): void {
    this.stop();
    this.by = p;
    this.appetite.feed();
  }
  stop(): void {
    if (this.by && this.by.hands === this.hands) this.by.hands = null;
    this.by = this.hands = null; this.t = this.late = this.waits = 0;
    this.tank.pull(0);
  }

  update(dt: number): void {
    this.appetite.tick(dt);
    this.waits = Math.max(0, this.waits - dt);
    const p = this.by;
    if (!p) return;
    if (!p.present || p.floor > 1 || p.seat || Math.hypot(p.x - TANK.x, p.z - TANK.z) > 2.5) return this.stop();
    const to = standAt(p.character.radius), near = Math.hypot(p.x - to.x, p.z - to.z) < 0.15 && !p.underWay;
    if (this.t === 0 && !near && (this.late += dt) < WALKS) return;
    const was = this.t, passes = (at: number): boolean => was < at && this.t >= at;
    this.t += dt;
    if (this.t >= AT.end) return this.stop();
    const k = pulledAt(this.t);
    this.tank.pull(k);
    if (!this.hands) { const r = p.character.radius, rest = (s: number): Vector3 => byTank(new Vector3(), TANK.z - to.z + s * r, 0.75, FEEDER.front + r); this.hands = new PullingHands(FACING, [rest(-1), rest(1)], true); }
    this.hands.update(dt, handleAt(this.spot, k), this.t < AT.go + 0.12);
    p.hands = this.t < AT.end - 0.25 ? this.hands : null;
    if (passes(AT.hold)) this.sounds.noise('chain', handleAt(this.spot, 0), 0.35);
    if (passes(AT.food)) { this.tank.sprinkle(AT.stop - AT.food); this.sounds.noise('flakes', byTank(this.spot, FEEDER.jar.x, 1.4, FEEDER.jar.z), 0.22); }
  }
}
