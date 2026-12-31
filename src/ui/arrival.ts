import { Vector3, type Camera } from 'three';
import type { Action } from '../core/bindings';
import { cleanName, NAME_LIMIT } from '../net/protocol';
import { calledAs, mayEnter, nameToShow, nickOf, type Standing, type User } from '../net/account';
import type { PlateText } from '../world/nameplate';
import { PAPERS } from './papers';
import type { AccountStrip } from './account';

export interface ArrivalActions {
  turn(by: -1 | 1): void;
  name(name: string): void;
  nick(nick: string): void;
  write(text: PlateText): void;
  done(): void;
}

export interface ArrivalPlaces {
  line: { x: number; y: number; z: number; w: number; h: number };
  sign: Record<'offered' | 'signed', { x: number; y: number; z: number; w: number; h: number }>;
  knob: { x: number; y: number; z: number };
  guest: { x: number; y: number; z: number; height: number };
}

const at = new Vector3();

export class Arrival {
  private root: HTMLElement;
  private field: HTMLInputElement;
  private note: HTMLElement;
  private enter: HTMLElement;
  private noteText: HTMLElement;
  private guest: HTMLElement;
  private turners: HTMLElement[] = [];
  private door: HTMLElement;
  private doorText: HTMLElement;
  private asked = false;
  private written = '';
  private before = '';
  private sign: PlateText['sign'] = 'asking';
  private user: User | null = null;
  private strip: AccountStrip | null = null;

  constructor(parent: HTMLElement, key: (action: Action, on: HTMLElement) => void, name: string, private act: ArrivalActions) {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, on: HTMLElement): HTMLElementTagNameMap[K] => {
      const e = document.createElement(tag);
      e.className = cls;
      on.appendChild(e);
      return e;
    };
    this.root = make('div', 'arrival locked', parent);
    this.field = make('input', 'arrival-field', this.root);
    this.field.type = 'text'; this.field.maxLength = NAME_LIMIT; this.field.autocomplete = 'off'; this.field.spellcheck = false;
    this.field.ariaLabel = 'Your name';
    this.field.value = name; this.field.disabled = true;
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
      b.addEventListener('click', () => { b.blur(); act.turn(by); });
      this.turners.push(b);
    }
    this.door = make('div', 'item arrival-door', this.root);
    key('interact', this.door);
    this.doorText = make('span', '', this.door);
    this.doorText.textContent = 'Step inside';
    const papers = make('nav', 'arrival-papers', this.root);
    for (const [page, text] of PAPERS) {
      const a = make('a', 'press', papers);
      a.href = page; a.target = '_blank'; a.textContent = text;
    }

    this.say();
    this.field.addEventListener('focus', () => { this.before = this.field.value; this.root.classList.add('writing'); this.say(); });
    this.field.addEventListener('input', () => { act.name(cleanName(this.field.value)); this.say(); });
    this.field.addEventListener('blur', () => {
      const written = cleanName(this.field.value), { user } = this;
      this.field.value = user ? calledAs(user, written) : written;
      if (user && this.field.value !== this.before) act.nick(nickOf(user, written));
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
    const own = this.user && empty && this.writing ? nameToShow(this.user) : '';
    this.noteText.textContent = own ? `Go by ${own}` : missing ? 'Write your name first' : this.writing ? 'Done' : '';
    this.enter.classList.toggle('off', !this.writing || (empty && !own));
    this.note.classList.toggle('lit', missing && !own);
    this.note.classList.toggle('off', !own && !missing && (!this.writing || empty));
  }

  setOpening(on: boolean): void {
    this.doorText.textContent = on ? 'The door is being unlocked' : 'Step inside';
  }

  get renaming(): boolean {
    return this.writing && this.user !== null;
  }

  get writing(): boolean {
    return this.root.classList.contains('writing');
  }

  show(on: boolean): void {
    if (this.root.classList.contains('on') === on) return;
    this.root.classList.toggle('on', on);
    if (!on) { this.asked = false; this.field.blur(); }
  }

  place(camera: Camera, places: ArrivalPlaces): void {
    if (!this.root.classList.contains('on')) return;
    if (this.asked && !this.writing) this.field.focus();
    const put = (e: HTMLElement, x: number, y: number, z: number, how: string): [number, number] => {
      at.set(x, y, z).project(camera);
      const px = ((at.x + 1) / 2) * innerWidth, py = ((1 - at.y) / 2) * innerHeight;
      e.style.transform = `translate(${px}px, ${py}px) ${how}`;
      return [px, py];
    };
    const { line, knob, guest } = places;
    const [, foot] = put(this.field, line.x, line.y - line.h / 2, line.z, 'translate(-50%, -100%)');
    at.set(line.x, line.y + line.h / 2, line.z).project(camera);
    const tall = foot - ((1 - at.y) / 2) * innerHeight;
    this.field.style.height = `${tall}px`; this.field.style.width = `${(line.w / line.h) * tall}px`;
    const text = this.field.value, on = this.writing && performance.now() % 1060 < 530;
    const caret = on ? [...text.slice(0, this.field.selectionStart ?? text.length)].length : -1;
    const plate: PlateText = { name: text, caret, sign: this.sign, writing: this.writing, ...(this.strip?.glow(performance.now()) ?? { doors: [], lit: {}, pressed: null }) }, wanted = JSON.stringify(plate);
    if (this.written !== wanted) { this.written = wanted; this.act.write(plate); }
    if (this.strip && (this.sign === 'offered' || this.sign === 'signed')) {
      const sign = places.sign[this.sign];
      const [, low] = put(this.strip.element, sign.x, sign.y - sign.h / 2, sign.z, 'translate(-50%, -100%)');
      at.set(sign.x, sign.y + sign.h / 2, sign.z).project(camera);
      const high = low - ((1 - at.y) / 2) * innerHeight;
      Object.assign(this.strip.element.style, { height: `${high}px`, width: `${(sign.w / sign.h) * high}px` });
    }
    put(this.note, line.x, line.y - 0.2575, line.z, 'translate(-50%, 0)');
    put(this.guest, guest.x, guest.y + guest.height + 0.03, guest.z, 'translate(-50%, -100%)');
    this.turners.forEach((b, i) => put(b, guest.x + (i ? 0.47 : -0.47), guest.y + guest.height * 0.42, guest.z, 'translate(-50%, -50%)'));
    put(this.door, knob.x, knob.y + 0.13, knob.z, 'translate(-50%, -100%)');
  }

  setGuest(name: string): void {
    this.guest.textContent = name;
  }

  mountAccount(strip: AccountStrip): void {
    this.strip = strip;
    this.root.appendChild(strip.element);
  }

  setStanding(standing: Standing, nick: string): void {
    const same = standing.user?.id === this.user?.id;
    this.user = standing.user;
    this.strip?.show(standing);
    this.sign = standing.user ? 'signed' : standing.doors.length ? 'offered' : 'none';
    const name = standing.user ? calledAs(standing.user, nick) : '';
    this.asked = false;
    this.root.classList.toggle('locked', !mayEnter(standing));
    this.field.disabled = !mayEnter(standing);
    if (name && !(same && this.writing)) {
      this.field.value = name;
      this.act.name(name);
    }
    this.say();
  }

  setWaiting(silent: boolean): void {
    this.user = null;
    this.strip?.show({ user: null, doors: [], visit: '' });
    this.sign = silent ? 'silent' : 'asking';
    this.asked = false;
    this.root.classList.add('locked');
    this.field.disabled = true;
    this.say();
  }

  rename(): void {
    this.field.focus();
    this.field.setSelectionRange(this.field.value.length, this.field.value.length);
  }

  ask(): void {
    if (this.sign !== 'none' && this.sign !== 'signed') { this.strip?.call(); return; }
    this.asked = true;
    this.field.focus();
    this.say();
  }
}
