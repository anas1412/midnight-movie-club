import { labelFor, type Layout } from '../core/keyboard-layout';
import { HIGHEST, isBlack, KEY_OF, LOWEST, TUNES } from '../play/piano';

const el = (tag: string, cls: string, parent: HTMLElement): HTMLElement => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };

/** The piano's keys along the bottom of the screen, each with the key of the keyboard that plays it. They can be clicked too. */
export class PianoKeys {
  private root: HTMLElement;
  private keys = new Map<number, HTMLElement>();
  private tunes: HTMLElement[] = [];
  private held: number | null = null;

  constructor(parent: HTMLElement, on: { press(note: number): void; release(note: number): void; tune(i: number): void; leave(): void }) {
    this.root = el('div', 'box piano', parent);
    const top = el('div', 'piano-top', this.root);
    TUNES.forEach((t, i) => {
      const b = el('button', 'press', top);
      b.textContent = t.name; b.tabIndex = -1;
      b.addEventListener('click', () => { b.blur(); on.tune(i); });
      this.tunes.push(b);
    });
    const leave = el('button', 'press piano-leave', top);
    leave.tabIndex = -1; leave.append('Get up');
    el('kbd', 'key', leave).textContent = 'Esc';
    leave.addEventListener('click', () => on.leave());
    const board = el('div', 'piano-keys', this.root), whites = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i).filter((n) => !isBlack(n));
    let at = 0;
    for (let n = LOWEST; n <= HIGHEST; n++) {
      const black = isBlack(n), k = el('div', black ? 'pk black' : 'pk', board);
      k.style.left = `${((black ? at - 0.3 : at) / whites.length) * 100}%`;
      k.style.width = `${((black ? 0.6 : 1) / whites.length) * 100}%`;
      if (!black) at++;
      k.dataset.note = String(n);
      this.keys.set(n, k);
    }
    // Pressed with the mouse, and slid along with it held.
    const under = (e: PointerEvent): number | null => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.pk'); return k ? Number(k.dataset.note) : null; };
    const move = (n: number | null): void => { if (n === this.held) return; if (this.held !== null) on.release(this.held); this.held = n; if (n !== null) on.press(n); };
    board.addEventListener('pointerdown', (e) => { e.preventDefault(); move(under(e)); });
    addEventListener('pointermove', (e) => { if (this.held !== null) move(under(e) ?? this.held); });
    for (const end of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(end, () => move(null));
    this.show(false);
  }

  show(on: boolean): void { this.root.classList.toggle('on', on); }
  label(layout: Layout): void { for (const [n, k] of this.keys) k.textContent = labelFor(KEY_OF.get(n)!, layout); }
  light(note: number, on: boolean): void { this.keys.get(note)?.classList.toggle('down', on); }
  /** Which tune the piano is playing by itself, or -1. */
  playing(i: number): void { this.tunes.forEach((t, k) => t.classList.toggle('lit', k === i)); }
}
