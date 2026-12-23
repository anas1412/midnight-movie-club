import { cleanName, NAME_LIMIT } from '../net/protocol';
import { icon } from './icons';

export interface ArrivalActions {
  /** Step to the previous (-1) or next (1) guest. */
  turn(by: -1 | 1): void;
  /** The name as it stands, cleaned; '' while there is none. */
  name(name: string): void;
  /** Done writing: the keys go back to the game. */
  done(): void;
}

/**
 * On the street, before the door: who you come as, and what you are called. Shown at the bottom of
 * the screen, laid out as the mirror's chooser is. While the name is being written every key is a
 * letter, so E opens the door only once the line is put down (Enter, Escape, or a click elsewhere).
 */
export class Arrival {
  private root: HTMLElement;
  private guest: HTMLElement;
  private field: HTMLInputElement;
  private note: HTMLElement;

  /** `key` draws the cap of the key that turns to the left or right. */
  constructor(parent: HTMLElement, key: (side: 'left' | 'right', on: HTMLElement) => void, name: string, act: ArrivalActions) {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, on: HTMLElement): HTMLElementTagNameMap[K] => {
      const e = document.createElement(tag);
      e.className = cls;
      on.appendChild(e);
      return e;
    };
    this.root = make('div', 'arrival', parent);
    make('div', 'dress-label', this.root).textContent = 'Come as';
    const row = make('div', 'dress-row', this.root);
    const turner = (by: -1 | 1, label: string): void => {
      const b = make('button', 'arrival-turn', row);
      b.type = 'button'; b.ariaLabel = label;
      key(by < 0 ? 'left' : 'right', b);
      // The button never keeps the focus: E is the door's, not its.
      b.addEventListener('click', () => { b.blur(); act.turn(by); });
    };
    turner(-1, 'Previous guest');
    this.guest = make('div', 'dress-name', row);
    this.guest.setAttribute('aria-live', 'polite');
    turner(1, 'Next guest');
    const line = make('label', 'arrival-line', this.root);
    make('span', 'arrival-what', line).textContent = 'Your name';
    this.field = make('input', 'arrival-field', line);
    this.field.type = 'text'; this.field.maxLength = NAME_LIMIT; this.field.autocomplete = 'off'; this.field.spellcheck = false;
    this.field.placeholder = 'Write it here';
    this.field.value = name;
    line.append(icon('pencil'));
    this.note = make('div', 'dress-note', this.root);
    this.field.addEventListener('focus', () => { this.root.classList.add('writing'); this.note.textContent = 'Press Enter when it is written'; });
    this.field.addEventListener('input', () => act.name(cleanName(this.field.value)));
    this.field.addEventListener('blur', () => {
      this.field.value = cleanName(this.field.value);
      this.root.classList.remove('writing');
      this.note.textContent = '';
      act.name(this.field.value);
    });
    this.field.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') { this.field.blur(); act.done(); }
      e.stopPropagation();
    });
  }

  /** Whether the name is being written just now. */
  get writing(): boolean {
    return this.root.classList.contains('writing');
  }

  show(on: boolean): void {
    if (this.root.classList.contains('on') === on) return;
    this.root.classList.toggle('on', on);
    if (!on) this.field.blur();
  }

  setGuest(name: string): void {
    this.guest.textContent = name;
  }

  /** The door was tried with no name written: the line is taken up, and says why. */
  ask(): void {
    this.field.focus();
    this.note.textContent = 'Write your name first, then press Enter';
  }
}
