import type { Action } from '../core/bindings';
import type { Emote } from '../characters/emotes';
import type { DanceName } from '../characters/dances';
import { icon, type IconName } from './icons';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
};

/** One thing to choose: its picture, its name, and the key that does it without the wheel, if there is one. */
export interface Choice<T extends string> { id: T; name: string; icon: IconName; key?: Action }
export const EMOTE_CHOICES: readonly Choice<Emote>[] = [
  { id: 'wave', name: 'Wave', icon: 'wave', key: 'wave' }, { id: 'applaud', name: 'Applaud', icon: 'applaud', key: 'applaud' },
  { id: 'laugh', name: 'Laugh', icon: 'laugh', key: 'laugh' }, { id: 'dance', name: 'Dance', icon: 'dance', key: 'dance' },
];
export const DANCE_CHOICES: readonly Choice<DanceName>[] = [
  { id: 'charleston', name: 'Charleston', icon: 'charleston' }, { id: 'shimmy', name: 'Shimmy', icon: 'shimmy' },
  { id: 'truckin', name: 'Truckin\u2019', icon: 'truckin' }, { id: 'snakehips', name: 'Snakehips', icon: 'snakehips' },
];
/** A key let go sooner than this, in milliseconds, was tapped and not held. */
const TAP = 200;
/** How far the mouse has to move, in pixels, before it points at anything; and the furthest from the middle it is counted. */
const FROM = 26, REACH = 90;

/** Which of `n` things set round a wheel, the first at the top and on clockwise, lies towards (`x`, `y`), y down the screen; -1 this near the middle. */
export function pointedAt(x: number, y: number, n: number): number {
  if (Math.hypot(x, y) < FROM) return -1;
  const turn = Math.atan2(x, -y) / (Math.PI * 2);
  return Math.round((turn + 1) * n) % n;
}

/**
 * Things to choose from, round the middle of the view: the emotes, or the dances. It is held open by its key, pointed at with the mouse, chosen by
 * letting go. Opened from the bar it stays, and a click chooses. It follows the mouse whether the room
 * has hold of it or not.
 */
export class Wheel<T extends string> {
  private root: HTMLElement;
  private items: { id: T; node: HTMLElement }[];
  private x = 0;
  private y = 0;
  private at = -1;
  /** Whether it stays open with its key up. */
  private stays = false;
  isOpen = false;
  private since = 0;

  /** With `onTap`, a tap of its key does that instead, and the wheel is not seen until the key has been held a moment. */
  constructor(parent: HTMLElement, choices: readonly Choice<T>[], keycap: (action: Action, on: HTMLElement) => void, private onPick: (id: T) => void, private onTap?: () => void) {
    this.root = el('div', onTap ? 'wheel held' : 'wheel', parent);
    // An odd number of them reaches higher than low: all are moved down by half of that, to stand in the middle of the round.
    const n = choices.length, turn = (i: number): number => (i / n) * Math.PI * 2, drop = (1 - Math.max(...choices.map((_, i) => -Math.cos(turn(i))))) / 2;
    this.items = choices.map((c, i) => {
      const node = el('div', 'wheel-item', this.root), a = turn(i);
      node.style.setProperty('--x', Math.sin(a).toFixed(4));
      node.style.setProperty('--y', (drop - Math.cos(a)).toFixed(4));
      node.append(icon(c.icon));
      el('span', '', node).textContent = c.name;
      if (c.key) keycap(c.key, node);
      return { id: c.id, node };
    });
    addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      if (document.pointerLockElement) {
        this.x += e.movementX; this.y += e.movementY;
        // Kept near the middle, so that turning to another one never takes a long way back.
        const far = Math.hypot(this.x, this.y);
        if (far > REACH) { this.x *= REACH / far; this.y *= REACH / far; }
      } else { this.x = e.clientX - innerWidth / 2; this.y = e.clientY - innerHeight / 2; }
      this.point(pointedAt(this.x, this.y, this.items.length));
    });
    // A click chooses, and does nothing else: it reaches neither the room nor what is under the wheel.
    addEventListener('mousedown', (e) => { if (this.isOpen) { e.preventDefault(); e.stopPropagation(); this.close(true); swallow(); } }, true);
    const swallow = (): void => {
      const stop = (e: Event): void => { e.preventDefault(); e.stopPropagation(); };
      addEventListener('click', stop, { capture: true, once: true });
      // No click comes of a press that ends somewhere else.
      addEventListener('mouseup', () => setTimeout(() => removeEventListener('click', stop, true)), { capture: true, once: true });
    };
  }

  private point(at: number): void {
    if (at === this.at) return;
    this.at = at;
    for (const [i, { node }] of this.items.entries()) node.classList.toggle('lit', i === at);
  }

  open(stays = false): void {
    this.x = this.y = 0;
    this.point(-1);
    this.stays = stays;
    this.since = performance.now();
    this.isOpen = true;
    this.root.classList.add('on');
  }

  /** Shuts it, and with `pick` does what is pointed at, if anything. */
  close(pick = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('on');
    if (pick && this.at >= 0) this.onPick(this.items[this.at].id);
  }

  /** Its key has come up, or (without `pick`) the window lost the keyboard while it was down. */
  released(pick: boolean): void {
    if (this.stays || !this.isOpen) return;
    if (pick && this.onTap && performance.now() - this.since < TAP) { this.close(); this.onTap(); }
    else this.close(pick);
  }
}
