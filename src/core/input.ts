import { Bindings, type Action } from './bindings';
import { inferLayout, type Layout } from './keyboard-layout';

type ActionListener = (action: Action) => void;

const SPIKE = 250;

export class Input {
  readonly bindings = new Bindings();
  private held = new Set<Action>();
  private listeners: ActionListener[] = [];
  private releases: ActionListener[] = [];
  private layoutListeners: ((layout: Layout) => void)[] = [];
  private dx = 0;
  private dy = 0;
  private wheel = 0;
  private dragging = false;
  enabled = true;

  constructor(private target: HTMLElement) {
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', () => this.held.clear());
    addEventListener('mousemove', this.onMouseMove);
    addEventListener('mouseup', () => (this.dragging = false));
    target.addEventListener('mousedown', () => (this.dragging = true));
    addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement && (e.target.type !== 'range' || e.code.startsWith('Arrow'))) return;
    const hint = inferLayout(e.code, e.key);
    if (hint) for (const fn of this.layoutListeners) fn(hint);
    if (!e.ctrlKey && !e.metaKey && !e.altKey && this.taken?.(e.code, true, e.repeat)) { e.preventDefault(); return; }
    const action = this.bindings.actionFor(e.code);
    if (this.alone) { if (action === 'mouse') e.preventDefault(); return; }
    if (!action) return;
    if (e.code === 'Tab' || e.code.startsWith('Arrow') || e.code === 'Space' || action === 'mouse' || e.altKey) e.preventDefault();
    if (e.repeat) return;
    this.held.add(action);
    for (const fn of this.listeners) fn(action);
    if (document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'text') e.preventDefault();
  };

  alone = false;
  taken: ((code: string, down: boolean, again: boolean) => boolean) | null = null;

  private onKeyUp = (e: KeyboardEvent): void => {
    this.taken?.(e.code, false, false);
    const action = this.bindings.actionFor(e.code);
    if (action === 'mouse') e.preventDefault();
    if (action && this.held.delete(action)) for (const fn of this.releases) fn(action);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (!(this.locked || this.dragging)) return;
    if (Math.abs(e.movementX) > SPIKE || Math.abs(e.movementY) > SPIKE) return;
    this.dx += e.movementX;
    this.dy += e.movementY;
  };

  get locked(): boolean {
    return document.pointerLockElement === this.target;
  }

  lock(): void {
    try {
      const raw = (this.target.requestPointerLock as (o?: { unadjustedMovement: boolean }) => Promise<void> | undefined).call(this.target, { unadjustedMovement: true });
      raw?.catch?.(() => { (this.target.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); });
    } catch {
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  isHeld(action: Action): boolean {
    return this.enabled && this.held.has(action);
  }

  axis(): { x: number; z: number } {
    if (!this.enabled) return { x: 0, z: 0 };
    return {
      x: (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0),
      z: (this.held.has('forward') ? 1 : 0) - (this.held.has('back') ? 1 : 0),
    };
  }

  consumeLook(): { dx: number; dy: number; wheel: number } {
    const out = { dx: this.dx, dy: this.dy, wheel: this.wheel };
    this.dx = this.dy = this.wheel = 0;
    return out;
  }

  onAction(fn: ActionListener): void {
    this.listeners.push(fn);
  }

  onRelease(fn: ActionListener): void {
    this.releases.push(fn);
  }

  onLayoutHint(fn: (layout: Layout) => void): void {
    this.layoutListeners.push(fn);
  }
}
