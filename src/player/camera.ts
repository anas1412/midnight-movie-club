import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp } from '../core/math';
import { castArm, type Bounds, type Box } from '../world/colliders';

const CALM = { most: 2.2, gain: 4 };

export class FollowCamera {
  yaw = 0;
  pitch = 0.22;
  zoom = 2.6;
  private arm = 2.6;
  readonly focus = new Vector3();
  private ready = false;
  calm = false;
  private pull = 0;

  constructor(readonly camera: PerspectiveCamera, private boxes: readonly Box[], private bounds: Bounds) {}

  setLevel(boxes: readonly Box[], bounds: Bounds): void {
    this.boxes = boxes; this.bounds = bounds;
  }

  snap(): void {
    this.ready = false;
  }

  standOff(by: number): void {
    this.zoom = this.arm = by;
  }

  get inside(): boolean {
    return this.arm < 0.45;
  }

  get firstPerson(): boolean {
    return this.zoom < 0.4;
  }

  look(dx: number, dy: number, wheel: number): void {
    this.yaw -= dx * 0.0026;
    this.pitch = clamp(this.pitch + dy * 0.0022, -0.6, 1.35);
    if (wheel) this.zoom = clamp(this.zoom + wheel * 0.55, 0, 4.2);
    if (this.zoom < 0.9 && wheel < 0) this.zoom = 0;
    if (this.zoom < 0.9 && wheel > 0) this.zoom = 1.2;
    this.pitch = Math.min(this.pitch, this.firstPerson ? 1.35 : 1.1);
  }

  update(dt: number, eye: Vector3): void {
    if (!this.ready) { this.focus.copy(eye); this.ready = true; }
    this.focus.lerp(eye, damp(14, dt));
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = { x: Math.sin(this.yaw) * cp, y: sp, z: Math.cos(this.yaw) * cp };
    const reach = this.firstPerson ? 0 : castArm(this.focus, dir, this.zoom, this.boxes, this.bounds, 0.22);
    const step = (reach - this.arm) * damp(reach < this.arm ? 20 : 5, dt);
    this.pull = step > 0 ? Math.min(CALM.most, this.pull + CALM.gain * dt) : 0;
    this.arm += this.calm ? Math.min(step, this.pull * dt) : step;
    this.camera.position.set(this.focus.x + dir.x * this.arm, this.focus.y + dir.y * this.arm, this.focus.z + dir.z * this.arm);
    this.camera.lookAt(this.camera.position.x - dir.x, this.camera.position.y - dir.y, this.camera.position.z - dir.z);
  }
}
