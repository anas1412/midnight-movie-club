import type { Action } from '../core/bindings';
import { cleanName, NAME_LIMIT } from '../net/protocol';

export interface ArrivalActions {
  /** Step to the previous (-1) or next (1) guest. */
  turn(by: -1 | 1): void;
  /** The name as it stands, cleaned; '' while there is none. */
  name(name: string): void;
  /** Done writing: the keys go back to the game. */
  done(): void;
}

/**
 * On the street, before the door: what you are called, who you come as, and the way in, in a box
 * beside the guest. While the name is being written every key is a letter, so E opens the door only
 * once the line is put down (Enter, Escape, or a click elsewhere), and the box says Enter instead.
 */
export class Arrival {
  private root: HTMLElement;
  private guest: HTMLElement;
  private field: HTMLInputElement;
  private go: HTMLElement;
  /** The door was tried with no name written: the last line says what is missing until there is one. */
  private asked = false;

  /** `key` draws the cap of an action's key. */
  constructor(parent: HTMLElement, key: (action: Action, on: HTMLElement) => void, name: string, act: ArrivalActions) {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, on: HTMLElement): HTMLElementTagNameMap[K] => {
      const e = document.createElement(tag);
      e.className = cls;
      on.appendChild(e);
      return e;
    };
    this.root = make('div', 'box arrival', parent);
    const line = make('label', 'row', this.root);
    make('span', 'arrival-what', line).textContent = 'Name';
    this.field = make('input', 'arrival-field', line);
    this.field.type = 'text'; this.field.maxLength = NAME_LIMIT; this.field.autocomplete = 'off'; this.field.spellcheck = false;
    this.field.placeholder = 'Write it here';
    this.field.value = name;
    const row = make('div', 'row', this.root);
    make('span', 'arrival-what', row).textContent = 'Guest';
    const turner = (by: -1 | 1, label: string): void => {
      const b = make('button', 'press', row);
      b.type = 'button'; b.ariaLabel = label;
      key(by < 0 ? 'left' : 'right', b);
      // The button never keeps the focus: E is the door's, not its.
      b.addEventListener('click', () => { b.blur(); act.turn(by); });
    };
    turner(-1, 'Previous guest');
    this.guest = make('span', 'dress-name', row);
    this.guest.setAttribute('aria-live', 'polite');
    turner(1, 'Next guest');
    const door = make('div', 'row', this.root);
    this.go = make('span', 'row-what', door);
    const enter = make('span', 'arrival-enter', door), written = make('span', 'arrival-written', door);
    key('interact', enter);
    make('kbd', 'key', written).textContent = 'Enter';
    this.say();
    this.field.addEventListener('focus', () => { this.root.classList.add('writing'); this.say(); });
    this.field.addEventListener('input', () => { act.name(cleanName(this.field.value)); this.say(); });
    this.field.addEventListener('blur', () => {
      this.field.value = cleanName(this.field.value);
      this.root.classList.remove('writing');
      this.asked = false;
      this.say();
      act.name(this.field.value);
    });
    this.field.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') { this.field.blur(); act.done(); }
      e.stopPropagation();
    });
  }

  /** The last line: what its key does now. */
  private say(): void {
    const missing = this.asked && !cleanName(this.field.value);
    this.go.textContent = missing ? 'Write your name first' : this.writing ? 'Done' : 'Step inside';
    this.go.classList.toggle('lit', missing);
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
    this.asked = true;
    this.field.focus();
    this.say();
  }
}
