import type { Action } from '../core/bindings';
import type { Emote } from '../characters/emotes';
import { icon } from './icons';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  parent.appendChild(node);
  return node;
};

export const EMOTE_NAMES: Record<Emote, string> = { wave: 'Wave', applaud: 'Applaud', laugh: 'Laugh', dance: 'Dance' };
/** How far the mouse has to move, in pixels, before it points at anything; and the furthest from the middle it is counted. */
const FROM = 26, REACH = 90;

/** Which of `n` things set round a wheel, the first at the top and on clockwise, lies towards (`x`, `y`), y down the screen; -1 this near the middle. */
export function pointedAt(x: number, y: number, n: number): number {
  if (Math.hypot(x, y) < FROM) return -1;
  const turn = Math.atan2(x, -y) / (Math.PI * 2);
  return Math.round((turn + 1) * n) % n;
}

/**
 * The emotes, round the middle of the view: held open by its key, pointed at with the mouse, chosen by
 * letting go. Opened from the bar it stays, and a click chooses. It follows the mouse whether the room
 * has hold of it or not.
 */
export class Wheel {
  private root: HTMLElement;
  private items: { emote: Emote; node: HTMLElement }[];
  private x = 0;
  private y = 0;
  private at = -1;
  /** Whether it stays open with its key up. */
  private stays = false;
  isOpen = false;

  constructor(parent: HTMLElement, emotes: readonly Emote[], keycap: (action: Action, on: HTMLElement) => void, private onPick: (emote: Emote) => void) {
    this.root = el('div', 'wheel', parent);
    // An odd number of them reaches higher than low: all are moved down by half of that, to stand in the middle of the round.
    const n = emotes.length, turn = (i: number): number => (i / n) * Math.PI * 2, drop = (1 - Math.max(...emotes.map((_, i) => -Math.cos(turn(i))))) / 2;
    this.items = emotes.map((emote, i) => {
      const node = el('div', 'wheel-item', this.root), a = turn(i);
      node.style.setProperty('--x', Math.sin(a).toFixed(4));
      node.style.setProperty('--y', (drop - Math.cos(a)).toFixed(4));
      node.append(icon(emote));
      el('span', '', node).textContent = EMOTE_NAMES[emote];
      keycap(emote, node);
      return { emote, node };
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
    this.isOpen = true;
    this.root.classList.add('on');
  }

  /** Shuts it, and with `pick` does what is pointed at, if anything. */
  close(pick = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('on');
    if (pick && this.at >= 0) this.onPick(this.items[this.at].emote);
  }

  /** Its key has come up, or (without `pick`) the window lost the keyboard while it was down. */
  released(pick: boolean): void {
    if (!this.stays) this.close(pick);
  }
}
