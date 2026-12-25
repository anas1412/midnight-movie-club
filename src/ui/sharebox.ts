import type { Clip, Reel } from '../net/protocol';
import { icon, type IconName } from './icons';

export interface ShareBoxActions {
  /** Puts on what the pasted line points to. Resolves to '' once it is done, or to why it cannot be. */
  add(line: string): Promise<string>;
  screen(): void;
  stop(): void;
  next(): void;
  drop(id: string): void;
  /** It has been closed, by its key or its button. */
  closed(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  parent.append(e);
  return e;
};

/** Where whatever goes on the big screen is chosen, and, once something is on, what comes after it. */
export class ShareBox {
  private shade: HTMLElement;
  private box: HTMLElement;
  private title: HTMLElement;
  private now: HTMLElement;
  private field: HTMLInputElement;
  private go: HTMLButtonElement;
  private note: HTMLElement;
  private goText: HTMLElement;
  private what: HTMLElement;
  private drawn = '';
  private busy = false;
  open = false;

  constructor(parent: HTMLElement, private on: ShareBoxActions) {
    this.shade = el('div', 'share-shade', parent);
    this.shade.addEventListener('click', (e) => { if (e.target === this.shade) this.close(); });
    const box = this.box = el('div', 'box share-box', this.shade);
    box.setAttribute('role', 'dialog');
    const top = el('div', 'row share-top', box);
    this.title = el('span', 'share-title', top);
    this.press(top, 'Close', 'Esc', () => this.close());
    this.now = el('div', 'share-now', box);
    const link = this.option(box, 'link');
    this.what = el('div', '', link, 'Paste a link');
    el('div', 'share-hint', link, 'YouTube, or a link straight to a video');
    const line = el('div', 'share-line', link);
    this.field = el('input', 'share-field', line);
    this.field.type = 'text'; this.field.maxLength = 2000; this.field.autocomplete = 'off'; this.field.spellcheck = false; this.field.placeholder = 'https://'; this.field.ariaLabel = 'Link to a video';
    this.go = this.press(line, 'Play', 'Enter', () => void this.submit());
    this.goText = this.go.querySelector('span')!;
    this.note = el('div', 'share-note', link);
    this.note.setAttribute('role', 'status');
    this.field.addEventListener('input', () => this.say(''));
    this.field.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') void this.submit(); else if (e.code === 'Escape') this.close(); else return;
      e.preventDefault(); e.stopPropagation();
    });
    const screen = el('button', 'press share-option', box);
    screen.type = 'button';
    screen.append(icon('share'));
    const words = el('div', 'share-what', screen);
    el('div', '', words, 'Share your screen');
    el('div', 'share-hint', words, 'Games, websites, anything else');
    screen.addEventListener('click', () => { screen.blur(); this.close(); this.on.screen(); });
  }

  private press(parent: HTMLElement, text: string, key: string, press: () => void): HTMLButtonElement {
    const b = el('button', 'item press', parent);
    b.type = 'button';
    el('span', '', b, text);
    if (key) el('kbd', 'key', b, key);
    b.addEventListener('click', () => { b.blur(); press(); });
    return b;
  }

  private option(parent: HTMLElement, name: IconName): HTMLElement {
    const row = el('div', 'share-option', parent);
    row.append(icon(name));
    return el('div', 'share-what', row);
  }

  private say(text: string, wrong = false): void {
    this.note.textContent = text;
    this.note.classList.toggle('lit', wrong);
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.say('Looking at the link');
    const why = await this.on.add(this.field.value);
    this.busy = false;
    this.say(why, why !== '');
    if (!why) this.field.value = '';
  }

  /** Stands at the side instead of in the middle, for a film that fills the window: nothing may lie on YouTube's player. */
  setAside(on: boolean): void { this.shade.classList.toggle('aside', on); }
  /** How much of the window it takes at the side, in pixels. */
  get room(): number { return this.open ? innerWidth - this.box.getBoundingClientRect().left + 16 : 0; }

  show(): void {
    this.open = true;
    this.shade.classList.add('on');
    this.say('');
    this.field.focus();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.shade.classList.remove('on');
    this.field.blur();
    this.on.closed();
  }

  /** `may`: whether the person here may stop and skip what is on. `mine`: which of those in line they may take out. */
  update(reel: Reel | null, next: readonly Clip[], may: boolean, mine: (c: Clip) => boolean, nameOf: (i: number) => string): void {
    const now = JSON.stringify([reel?.clip, next, may, next.map(mine), next.map((c) => nameOf(c.by)), reel && nameOf(reel.clip.by)]);
    if (now === this.drawn) return;
    this.drawn = now;
    this.title.textContent = reel ? 'On the big screen' : 'What are we watching?';
    this.what.textContent = reel ? 'Add something to watch next' : 'Paste a link';
    this.goText.textContent = reel ? 'Add' : 'Play';
    this.now.replaceChildren();
    if (!reel) return;
    const line = (c: Clip, name: IconName): HTMLElement => {
      const words = this.option(this.now, name);
      el('div', 'share-name', words, c.title || 'A video');
      if (c.by >= 0) el('div', 'share-hint', words, `From ${nameOf(c.by)}`);
      return words.parentElement!;
    };
    const on = line(reel.clip, 'film');
    on.classList.add('lit');
    if (may) {
      if (next.length) this.press(on, 'Skip', '', () => this.on.next());
      this.press(on, 'Stop', '', () => this.on.stop());
    }
    if (next.length) el('div', 'share-hint share-next', this.now, 'Up next');
    for (const c of next) {
      const row = line(c, c.kind === 'youtube' ? 'film' : 'link');
      if (!mine(c)) continue;
      const b = el('button', 'press', row);
      b.type = 'button'; b.title = b.ariaLabel = `Take out ${c.title || 'this video'}`;
      b.append(icon('remove'));
      b.addEventListener('click', () => this.on.drop(c.id));
    }
  }
}
