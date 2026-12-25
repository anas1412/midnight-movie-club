import { Matrix4, Vector3, type Camera } from 'three';
import type { Player } from './player';

const view = new Matrix4(), plane = new Matrix4(), across = new Vector3(), down = new Vector3();

/**
 * The CSS transform that lays a `w` by `h` box on a flat rectangle in the world as `camera` sees it, given its
 * top-left, top-right and bottom-left corners, in a window of `width` by `height`. The browser itself cuts off
 * whatever is behind the camera, so the picture holds with one corner out of sight, up close beside the screen.
 */
export function planeTransform(w: number, h: number, corners: readonly Vector3[], camera: Camera, width: number, height: number): number[] {
  const [a, b, , d] = corners;
  across.subVectors(b, a).divideScalar(w); down.subVectors(d, a).divideScalar(h);
  plane.set(across.x, down.x, 0, a.x, across.y, down.y, 0, a.y, across.z, down.z, 0, a.z, 0, 0, 0, 1);
  const m = view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(plane).elements, out: number[] = [];
  // From the camera's own measure, -1 to 1 with up as up, to pixels from the window's top left.
  for (const c of [0, 1, 3]) {
    const x = m[c * 4], y = m[c * 4 + 1], k = m[c * 4 + 3];
    out.push(((x + k) / 2) * width, ((k - y) / 2) * height, 0, k);
    if (c === 1) out.push(0, 0, 1, 0);
  }
  return out;
}

/**
 * Where the big screen's own player lies. In the room it is behind the canvas, seen through the screen, which is
 * cut open: guests and lamps before it still hide it. Watching, it comes to the front. It is moved by style alone:
 * taken out of the page and put back, a frame would load all over again.
 */
export class Stage {
  private layer = document.createElement('div');
  private player: Player | null = null;
  private front = false;
  /** Called when the picture is clicked while watching. */
  onClick: () => void = () => {};

  constructor(parent: HTMLElement, before: Element) {
    this.layer.className = 'stage';
    parent.insertBefore(this.layer, before);
    this.layer.addEventListener('click', () => this.onClick());
  }

  show(player: Player | null): void {
    this.player = player;
    if (player) this.layer.replaceChildren(player.el); else this.layer.replaceChildren();
    this.layer.classList.toggle('on', player !== null);
  }

  setFront(front: boolean): void {
    if (front === this.front) return;
    this.front = front;
    this.layer.classList.toggle('front', front);
  }

  /** Behind the canvas: on the screen, as the camera sees it. */
  place(corners: readonly Vector3[], camera: Camera, width: number, height: number): void {
    if (!this.player) return;
    this.lay(`matrix3d(${planeTransform(this.player.box.w, this.player.box.h, corners, camera, width, height).map((n) => n.toFixed(8)).join(',')})`);
  }

  /** In front: as large as fits a window of `width` by `height`. */
  fit(width: number, height: number): void {
    if (!this.player) return;
    const { w, h } = this.player.box, k = Math.min(width / w, height / h);
    this.lay(`translate(${((width - w * k) / 2).toFixed(2)}px, ${((height - h * k) / 2).toFixed(2)}px) scale(${k.toFixed(5)})`);
  }

  private lay(transform: string): void {
    const { el, box } = this.player!;
    el.style.width = `${box.w}px`; el.style.height = `${box.h}px`;
    el.style.transform = transform;
  }
}
