import type { Reel } from '../net/protocol';
import type { Player, Subtitles } from '../show/player';
import { icon, type IconName } from './icons';
import { slider } from './people';
import { SUBTITLE_FILES } from '../film/subs';

/** `4:09`, or `1:02:09` from an hour up. */
export function clockFace(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds)), two = (n: number): string => String(n).padStart(2, '0'), h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

const SIZES: [string, number][] = [['Small', -1], ['Normal', 0], ['Large', 1], ['Largest', 2]];
/** Milliseconds without a touch of the mouse or a key before the controls step aside for the film. */
const IDLE = 3000;

export interface StripActions {
  toggle(): void;
  skip(by: number): void;
  seek(at: number): void;
  rate(rate: number): void;
  /** Whether it starts over when it ends. */
  repeat(on: boolean): void;
  volume(volume: number): void;
  subtitles(s: Subtitles): void;
  height(h: number): void;
  /** Subtitle files chosen from this computer. */
  add(files: File[]): void;
  /** Shows the subtitles so many seconds later than written. */
  shift(seconds: number): void;
  /** Hands the remote to guest `i`. */
  give(i: number): void;
  /** The share box: what comes next, and stopping. */
  list(): void;
  room(): void;
}
export interface StripView {
  reel: Reel; at: number; here: Player | null;
  /** Whether the person here has the remote, and may hand it on or take it back. */
  mine: boolean; gives: boolean;
  /** Everyone in the room, and who of them has the remote; nobody for someone alone in the house. */
  people: { i: number; name: string }[]; holder: number;
  subtitles: Subtitles; shift: number; height: number;
}
type Choice = 'subtitles' | 'speed' | 'height' | 'remote';
/** How far one press moves the subtitles, in seconds. */
const NUDGE = 0.5;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.append(e);
  return e;
};
const say = (e: HTMLElement, text: string): void => { if (e.textContent !== text) e.textContent = text; };

/**
 * The film's controls, along the bottom. They never lie on the picture: it makes room for them, and has
 * the whole window again once they are gone. What there is to choose from opens in the strip itself, in a row above.
 */
export class Strip {
  readonly root: HTMLElement;
  private choices: HTMLElement;
  private line: HTMLInputElement;
  private time: HTMLElement;
  private toggle: HTMLButtonElement;
  private runs: HTMLElement[] = [];
  private again: HTMLButtonElement;
  private buttons: Record<Choice, { root: HTMLButtonElement; label: HTMLElement }>;
  private sound: HTMLInputElement;
  private mute: HTMLElement;
  private roomKey: HTMLElement;
  private files: HTMLInputElement;
  private open: Choice | null = null;
  /** The subtitle list shows the languages to translate into. */
  private translating = false;
  /** A file is being chosen: the list stays until it is. */
  private adding = false;
  private drawn = '';
  private dragging = false;
  private touchedAt = 0;
  private view: StripView | null = null;
  /** How tall it stands now, in pixels. */
  height = 0;

  constructor(parent: HTMLElement, private on: StripActions) {
    const root = this.root = el('div', 'strip', parent);
    this.choices = el('div', 'strip-choices', root);
    const line = this.line = slider('Where the film is', () => {});
    line.classList.add('strip-line');
    line.step = '1';
    // Its own hand on the bar while it is being moved: the film's time does not pull it back.
    line.addEventListener('input', () => { this.dragging = true; this.fill(); this.sayTime(Number(line.value)); });
    line.addEventListener('change', () => { this.dragging = false; line.blur(); on.seek(Number(line.value)); });
    root.append(line);
    const row = el('div', 'strip-row', root);
    this.toggle = this.button(row, 'pause', '', 'Space', () => on.toggle());
    this.toggle.classList.add('strip-play');
    this.runs = [this.toggle, this.button(row, 'back', '10 s', '←', () => on.skip(-10)), this.button(row, 'ahead', '10 s', '→', () => on.skip(10))];
    this.again = this.button(row, 'repeat', 'Repeat', '', () => on.repeat(!this.view?.reel.again));
    this.time = el('span', 'strip-time', row);
    el('span', 'row-what', row);
    const choice = (c: Choice, name: IconName, key: string): { root: HTMLButtonElement; label: HTMLElement } => {
      const b = this.button(row, name, ' ', key, () => this.choose(c));
      return { root: b, label: b.querySelector('span:not(.icon)')! };
    };
    this.buttons = { subtitles: choice('subtitles', 'captions', 'C'), speed: choice('speed', 'speed', ''), height: choice('height', 'picture', ''), remote: choice('remote', 'remote', '') };
    const sound = el('label', 'item', row);
    sound.append(icon('sound'));
    this.sound = slider('Volume of the big screen', (v) => on.volume(v));
    this.sound.classList.add('strip-sound');
    this.sound.addEventListener('change', () => this.sound.blur());
    sound.append(this.sound);
    this.mute = el('span', 'off', sound);
    this.mute.textContent = 'No sound';
    this.button(row, 'list', 'Up next', 'T', () => on.list());
    this.roomKey = this.button(row, 'watch', 'Back to the room', 'V', () => on.room());
    const files = this.files = el('input', 'off', root);
    files.type = 'file'; files.multiple = true; files.accept = SUBTITLE_FILES;
    // Emptied, so that the same file can be chosen again.
    files.addEventListener('change', () => { const chosen = [...files.files ?? []]; files.value = ''; if (chosen.length) { this.choose(null); on.add(chosen); } });
    new ResizeObserver(() => { this.height = root.offsetHeight; }).observe(root);
    for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => { this.touchedAt = performance.now(); }, { passive: true });
  }

  private button(parent: HTMLElement, name: IconName, text: string, key: string, press: () => void): HTMLButtonElement {
    const b = el('button', 'item press', parent);
    b.type = 'button';
    b.append(icon(name));
    if (text) el('span', '', b).textContent = text;
    if (key) el('kbd', 'key', b).textContent = key;
    b.addEventListener('click', () => { b.blur(); press(); });
    return b;
  }

  /** Opens what there is to choose from, or closes it. */
  choose(c: Choice | null): void {
    const none = (c === 'subtitles' && !this.reads) || (c === 'height' && !this.sizes) || (c === 'remote' && !this.view?.gives);
    this.translating = false;
    this.open = c === this.open || none ? null : c;
    this.touchedAt = performance.now();
    this.draw();
  }
  /** Whether there are subtitles to choose from, or a way to add some. */
  private get reads(): boolean { const p = this.view?.here; return !!p && (p.draws || p.tracks.length > 0); }
  /** Whether there is more than one height to choose from. */
  private get sizes(): boolean { return (this.view?.here?.heights.length ?? 0) > 1; }
  get choosing(): boolean { return this.open !== null; }

  /** Whether the controls are wanted: something was touched a moment ago, or the film stands still. */
  awake(now: number): boolean {
    return now - this.touchedAt < IDLE || this.open !== null || this.dragging || this.root.matches(':hover') || !!this.view?.reel.paused;
  }

  setSound(volume: number): void {
    this.sound.value = String(Math.round(volume * 100));
    this.sound.style.setProperty('--at', `${this.sound.value}%`);
  }

  /** `watching`: the film fills the window, so there is a way back to the room. */
  update(view: StripView | null, watching: boolean): void {
    this.view = view;
    this.root.classList.toggle('on', view !== null);
    this.roomKey.classList.toggle('off', !watching);
    if (!view) { this.open = null; this.dragging = false; return; }
    // Only what this clip has to offer is offered.
    const { reel, at, here, mine } = view, skips = !reel.live && here?.skips !== false;
    for (const b of this.runs) b.classList.toggle('off', !mine || (!skips && b !== this.toggle));
    // Whoever has no say over it is still told why it starts over.
    this.again.classList.toggle('off', !skips || (!mine && !reel.again));
    this.again.classList.toggle('lit', reel.again);
    this.again.disabled = !mine;
    this.again.ariaPressed = String(reel.again);
    const sign = reel.paused ? 'play' : 'pause';
    if (this.toggle.dataset.sign !== sign) {
      this.toggle.dataset.sign = sign; this.toggle.ariaLabel = reel.paused ? 'Play' : 'Pause';
      this.toggle.querySelector('.icon')!.replaceWith(icon(sign));
    }
    this.line.classList.toggle('off', reel.live || !reel.long);
    this.line.disabled = !mine || !skips;
    if (!this.dragging) {
      this.line.max = String(Math.max(1, Math.floor(reel.long)));
      this.line.value = String(Math.floor(at));
      this.fill();
      this.sayTime(at);
    }
    const track = here && [...here.tracks, ...here.translations].find((t) => t.code === view.subtitles.code);
    this.buttons.subtitles.root.classList.toggle('off', !this.reads);
    this.buttons.subtitles.root.classList.toggle('lit', !!track);
    say(this.buttons.subtitles.label, track?.name ?? 'Subtitles');
    this.buttons.speed.root.classList.toggle('off', !mine || reel.live || (here?.rates.length ?? 0) < 2);
    this.buttons.speed.root.classList.toggle('lit', reel.rate !== 1);
    say(this.buttons.speed.label, `${reel.rate}×`);
    this.sound.classList.toggle('off', here?.audible === false);
    this.mute.classList.toggle('off', here?.audible !== false);
    // With nothing to choose from it only says what the video is.
    this.buttons.height.root.classList.toggle('off', !here?.height);
    this.buttons.height.root.disabled = !this.sizes;
    if (this.open === 'height' && !this.sizes) this.open = null;
    say(this.buttons.height.label, `${here?.height ?? 0}p`);
    const { people, holder, gives } = view, who = people.find((p) => p.i === holder);
    this.buttons.remote.root.classList.toggle('off', !who);
    this.buttons.remote.root.classList.toggle('lit', mine);
    this.buttons.remote.root.disabled = !gives;
    if (this.open === 'remote' && !(who && gives)) this.open = null;
    say(this.buttons.remote.label, mine ? 'You have the remote' : `${who?.name ?? ''} has the remote`);
    this.draw();
  }

  private fill(): void { this.line.style.setProperty('--at', `${(Number(this.line.value) / Number(this.line.max)) * 100}%`); }

  private sayTime(at: number): void {
    const { reel, mine } = this.view!;
    const where = reel.live ? 'Live' : reel.long ? `${clockFace(at)} / ${clockFace(reel.long)}` : clockFace(at);
    say(this.time, reel.hold && !reel.paused ? (this.view!.here && at > this.view!.here.ready - 3 ? 'Waiting for more of the video' : 'Waiting for everyone') : reel.paused && !mine ? `${where} · Paused` : where);
  }

  private draw(): void {
    const v = this.view;
    if (!v || !this.open) { if (this.drawn) { this.choices.replaceChildren(); this.drawn = ''; } return; }
    const language = (t: { code: string; name: string }): [string, boolean, () => void] => [t.name, t.code === v.subtitles.code, () => this.on.subtitles({ ...v.subtitles, code: t.code })];
    const own = v.here?.tracks ?? [], more = (v.here?.translations ?? []).filter((t) => !own.some((o) => o.code === t.code)), into = more.find((t) => t.code === v.subtitles.code);
    const options: [string, boolean, () => void][] = this.open === 'remote'
      ? v.people.map((p) => [p.name, p.i === v.holder, () => this.on.give(p.i)])
      : this.open === 'speed'
      ? (v.here?.rates ?? []).map((r) => [`${r}×`, r === v.reel.rate, () => this.on.rate(r)])
      : this.open === 'height'
        ? [['Best for this screen', v.height === 0, () => this.on.height(0)], ...(v.here?.heights ?? []).map((h, _, all): [string, boolean, () => void] => [`${h}p`, v.height > 0 && h === (all.find((x) => x <= v.height) ?? all.at(-1)), () => this.on.height(h)])]
        : this.translating ? more.map(language) : [['Off', ![...own, ...more].some((t) => t.code === v.subtitles.code), () => this.on.subtitles({ ...v.subtitles, code: '' })],
          ...own.map(language),
          ...(more.length ? [[into ? `Translated: ${into.name}` : 'Translate', !!into, () => { this.translating = true; }] as [string, boolean, () => void]] : []),
          ...(v.here?.draws ? [['Add a file', false, () => { this.adding = true; this.files.click(); }] as [string, boolean, () => void]] : [])];
    const by = Math.abs(v.shift);
    const times: typeof options = this.open === 'subtitles' && v.here?.draws && own.some((t) => t.code === v.subtitles.code)
      ? [['Show earlier', false, () => this.on.shift(v.shift - NUDGE)], [by ? `${by} s ${v.shift > 0 ? 'later' : 'earlier'}` : 'On time', by > 0, () => this.on.shift(0)], ['Show later', false, () => this.on.shift(v.shift + NUDGE)]] : [];
    const sizes: typeof options = this.open === 'subtitles' && v.subtitles.code ? SIZES.map(([name, size]) => [name, size === v.subtitles.size, () => this.on.subtitles({ ...v.subtitles, size })]) : [];
    const now = JSON.stringify([this.open, options, sizes, times]);
    if (now === this.drawn) return;
    this.drawn = now;
    this.choices.replaceChildren();
    for (const list of [sizes, times, options]) {
      if (!list.length) continue;
      const row = el('div', 'strip-options', this.choices);
      for (const [name, lit, pick] of list) {
        const b = el('button', lit ? 'press lit' : 'press', row);
        b.type = 'button'; b.textContent = name; b.ariaPressed = String(lit);
        // Sizes and times are tried one after another; anything else is chosen once.
        b.addEventListener('click', () => { const was = this.translating; this.adding = false; pick(); if (list === options && this.translating === was && !this.adding) this.choose(null); else this.draw(); });
      }
    }
  }
}
