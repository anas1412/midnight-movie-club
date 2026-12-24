import { Vector3, type Camera } from 'three';
import type { Action } from '../core/bindings';
import { cleanName, NAME_LIMIT } from '../net/protocol';

export interface ArrivalActions {
  /** Step to the previous (-1) or next (1) guest. */
  turn(by: -1 | 1): void;
  /** The name as it stands, cleaned; '' while there is none. */
  name(name: string): void;
  /** Writes the name on the plate as it stands, with the writing mark after `caret` letters (-1 for none). */
  write(name: string, caret: number): void;
  /** Done writing: the keys go back to the game. */
  done(): void;
}

/** Where on the street each part stands, in metres (world/exterior.ts, STREET), and how tall the guest there is. */
export interface ArrivalPlaces {
  /** Where the name plate is written on: the middle of the place, and its size. A click there takes up the pen. */
  line: { x: number; y: number; z: number; w: number; h: number };
  knob: { x: number; y: number; z: number };
  guest: { x: number; y: number; z: number; height: number };
}

const at = new Vector3();

/**
 * On the street, before the door. Everything is where it belongs: your name on the line of the brass
 * plate, the keys that change who you come as at either side of the guest with their name overhead, and
 * the way in by the door's knob. Nothing covers the guest. While the name is being written every key is a
 * letter, so E opens the door only once the line is put down (Enter, Escape, or a click elsewhere).
 */
export class Arrival {
  private root: HTMLElement;
  private field: HTMLInputElement;
  /** Under the plate: what to do with the line, when there is something to say. */
  private note: HTMLElement;
  private enter: HTMLElement;
  private noteText: HTMLElement;
  private guest: HTMLElement;
  private turners: HTMLElement[] = [];
  private door: HTMLElement;
  /** The door was tried with no name written: the note says so until there is one. */
  private asked = false;
  /** The plate as last written. */
  private written = '';

  /** `key` draws the cap of an action's key. */
  constructor(parent: HTMLElement, key: (action: Action, on: HTMLElement) => void, name: string, private act: ArrivalActions) {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, on: HTMLElement): HTMLElementTagNameMap[K] => {
      const e = document.createElement(tag);
      e.className = cls;
      on.appendChild(e);
      return e;
    };
    this.root = make('div', 'arrival', parent);
    this.field = make('input', 'arrival-field', this.root);
    this.field.type = 'text'; this.field.maxLength = NAME_LIMIT; this.field.autocomplete = 'off'; this.field.spellcheck = false;
    this.field.ariaLabel = 'Your name';
    this.field.value = name;
    this.note = make('div', 'arrival-note item', this.root);
    this.enter = make('kbd', 'key', this.note);
    this.enter.textContent = 'Enter';
    this.noteText = make('span', '', this.note);

    this.guest = make('div', 'arrival-guest', this.root);
    this.guest.setAttribute('aria-live', 'polite');
    for (const by of [-1, 1] as const) {
      const b = make('button', 'press arrival-turn', this.root);
      b.type = 'button'; b.ariaLabel = by < 0 ? 'Previous guest' : 'Next guest';
      key(by < 0 ? 'left' : 'right', b);
      // The button never keeps the focus: E is the door's, not its.
      b.addEventListener('click', () => { b.blur(); act.turn(by); });
      this.turners.push(b);
    }
    // A key's to press, not a thing to click, as at every other door and chair.
    this.door = make('div', 'item arrival-door', this.root);
    key('interact', this.door);
    this.door.append('Step inside');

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

  private say(): void {
    const empty = !cleanName(this.field.value), missing = this.asked && empty;
    this.noteText.textContent = missing ? 'Write your name first' : this.writing ? 'Done' : '';
    this.enter.classList.toggle('off', !this.writing || empty);
    this.note.classList.toggle('lit', missing);
    this.note.classList.toggle('off', !missing && (!this.writing || empty));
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

  /** Puts every part where its thing is in the picture just now: once a frame, as the camera drifts. */
  place(camera: Camera, places: ArrivalPlaces): void {
    if (!this.root.classList.contains('on')) return;
    const put = (e: HTMLElement, x: number, y: number, z: number, how: string): [number, number] => {
      at.set(x, y, z).project(camera);
      const px = ((at.x + 1) / 2) * innerWidth, py = ((1 - at.y) / 2) * innerHeight;
      e.style.transform = `translate(${px}px, ${py}px) ${how}`;
      return [px, py];
    };
    const { line, knob, guest } = places;
    // The field lies unseen over its place on the plate, to be clicked and typed in; the letters are the plate's own.
    const [, foot] = put(this.field, line.x, line.y - line.h / 2, line.z, 'translate(-50%, -100%)');
    at.set(line.x, line.y + line.h / 2, line.z).project(camera);
    const tall = foot - ((1 - at.y) / 2) * innerHeight;
    this.field.style.height = `${tall}px`; this.field.style.width = `${(line.w / line.h) * tall}px`;
    const text = this.field.value, on = this.writing && performance.now() % 1060 < 530;
    const caret = on ? [...text.slice(0, this.field.selectionStart ?? text.length)].length : -1;
    if (this.written !== `${caret} ${text}`) { this.written = `${caret} ${text}`; this.act.write(text, caret); }
    put(this.note, line.x, line.y - 0.17, line.z, 'translate(-50%, 0)');
    put(this.guest, guest.x, guest.y + guest.height + 0.03, guest.z, 'translate(-50%, -100%)');
    this.turners.forEach((b, i) => put(b, guest.x + (i ? 0.47 : -0.47), guest.y + guest.height * 0.42, guest.z, 'translate(-50%, -50%)'));
    put(this.door, knob.x, knob.y + 0.13, knob.z, 'translate(-50%, -100%)');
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
