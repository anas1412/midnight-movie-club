import type { Clip, Reel } from '../net/protocol';
import { icon, type IconName } from './icons';

/** A video of the person's own, as the box shows it before it starts. */
export interface VideoView {
  name: string;
  /** Its length and size, or what is being done with it. */
  about: string;
  /** What everyone starts with, by its place in the list; -1 for none. */
  subtitles: string[]; pick: number;
  sounds: { n: number; name: string }[]; sound: number;
  /** Something the person should know, or why it cannot be. */
  note: string;
  /** Ready to start; already on its way. */
  can: boolean; busy: boolean;
}

export interface ShareBoxActions {
  /** Files chosen from this computer: a video, subtitles, or both. */
  files(files: File[]): void;
  start(): void;
  /** Back from the video to the other ways. */
  back(): void;
  pick(i: number): void;
  sound(n: number): void;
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
  private ways: HTMLElement;
  private video: HTMLElement;
  private files: HTMLInputElement;
  private shown = '';
  private view: VideoView | null = null;
  private running = false;
  private drawn = '';
  private busy = false;
  open = false;

  /** `accept`: the files to choose from, or '' where there is nowhere to send them. */
  constructor(parent: HTMLElement, accept: string, private on: ShareBoxActions) {
    this.shade = el('div', 'share-shade', parent);
    this.shade.addEventListener('click', (e) => { if (e.target === this.shade) this.close(); });
    const box = this.box = el('div', 'box share-box', this.shade);
    box.setAttribute('role', 'dialog');
    const top = el('div', 'row share-top', box);
    this.title = el('span', 'share-title', top);
    this.press(top, 'Close', 'Esc', () => this.close());
    this.now = el('div', 'share-now', box);
    const ways = this.ways = el('div', '', box);
    this.video = el('div', 'share-video off', box);
    const link = this.option(ways, 'link');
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
    const files = this.files = el('input', 'off', box);
    files.type = 'file'; files.multiple = true; files.accept = accept;
    // Emptied, so that the same file can be chosen again.
    files.addEventListener('change', () => { const chosen = [...files.files ?? []]; files.value = ''; if (chosen.length) this.on.files(chosen); });
    if (accept) this.way('film', 'Choose a video', 'From your computer. Pick its subtitle file too, if it has one', () => files.click());
    this.way('share', 'Share your screen', 'Games, websites, anything else', () => { this.close(); this.on.screen(); });
    // On the video's page nothing is typed, so its keys are listened for everywhere.
    addEventListener('keydown', (e) => {
      if (!this.open || !this.view || e.repeat) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (this.view.can) this.on.start(); } else if (e.code === 'Escape') this.close(); else return;
      e.preventDefault(); e.stopPropagation();
    }, true);
  }

  private way(name: IconName, what: string, hint: string, press: () => void): void {
    const b = el('button', 'press share-option', this.ways);
    b.type = 'button';
    b.append(icon(name));
    const words = el('div', 'share-what', b);
    el('div', '', words, what);
    el('div', 'share-hint', words, hint);
    b.addEventListener('click', () => { b.blur(); press(); });
  }

  /** The person's own video in place of the other ways; null brings those back. */
  setVideo(v: VideoView | null): void {
    const now = JSON.stringify(v);
    if (now === this.shown) return;
    this.shown = now;
    const was = this.view;
    this.view = v;
    this.ways.classList.toggle('off', v !== null); this.now.classList.toggle('off', v !== null); this.video.classList.toggle('off', v === null);
    this.head();
    this.video.replaceChildren();
    if (!v) { if (was && this.open) this.field.focus(); return; }
    if (!was) this.field.blur();
    const film = this.option(this.video, 'film');
    el('div', 'share-name', film, v.name);
    if (v.about) el('div', 'share-hint', film, v.about);
    const row = (name: IconName, label: string, options: [string, boolean, () => void][]): HTMLElement => {
      const what = this.option(this.video, name), list = el('div', 'share-picks', what);
      list.setAttribute('role', 'group'); list.ariaLabel = label;
      for (const [text, lit, pick] of options) {
        const b = el('button', lit ? 'press lit' : 'press', list, text);
        b.type = 'button'; b.disabled = v.busy; b.ariaPressed = String(lit);
        b.addEventListener('click', () => { b.blur(); pick(); });
      }
      return what;
    };
    if (v.sounds.length > 1) el('div', 'share-hint', row('sound', 'Sound', v.sounds.map((s) => [s.name, s.n === v.sound, () => this.on.sound(s.n)])), 'What everyone hears');
    if (v.can || v.busy) {
      const what = row('captions', 'Subtitles', v.subtitles.length ? [...v.subtitles.map((s, i): [string, boolean, () => void] => [s, i === v.pick, () => this.on.pick(i)]), ['Off', v.pick < 0, () => this.on.pick(-1)]] : []);
      if (!v.subtitles.length) el('div', '', what, 'No subtitles');
      const hint = el('div', 'share-hint', what, v.subtitles.length ? 'Everyone can change theirs later. ' : 'Add them if you have the file. ');
      if (!v.busy) { const b = el('button', 'press', hint, v.subtitles.length ? 'Add another' : 'Add a file'); b.type = 'button'; b.addEventListener('click', () => { b.blur(); this.files.click(); }); }
    }
    const foot = el('div', 'share-foot', this.video);
    el('div', 'share-tell', foot, v.note).setAttribute('role', 'status');
    this.press(foot, v.busy ? 'Cancel' : 'Back', '', () => this.on.back());
    if (v.can) this.press(foot, this.running ? 'Add for everyone' : 'Start for everyone', 'Enter', () => this.on.start()).classList.add('lit');
  }

  private head(): void { this.title.textContent = this.view ? 'Your video' : this.running ? 'On the big screen' : 'What are we watching?'; }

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
    if (!this.view) this.field.focus();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.shade.classList.remove('on');
    this.field.blur();
    this.on.closed();
  }

  /** `may`: whether the person here may stop and skip what is on. `mine`: which of those in line they may take out. */
  update(reel: Reel | null, next: readonly Clip[], may: boolean, mine: (c: Clip) => boolean, nameOf: (i: number) => string, sending: (c: Clip) => string): void {
    const now = JSON.stringify([reel?.clip, next, may, next.map(mine), next.map((c) => nameOf(c.by)), reel && nameOf(reel.clip.by), reel && sending(reel.clip), next.map(sending)]);
    if (now === this.drawn) return;
    this.drawn = now;
    this.running = reel !== null;
    this.head();
    this.what.textContent = reel ? 'Add something to watch next' : 'Paste a link';
    this.goText.textContent = reel ? 'Add' : 'Play';
    this.now.replaceChildren();
    if (!reel) return;
    const line = (c: Clip, name: IconName): HTMLElement => {
      const words = this.option(this.now, name);
      el('div', 'share-name', words, c.title || 'A video');
      const from = [c.by >= 0 ? `From ${nameOf(c.by)}` : '', sending(c)].filter(Boolean).join('. ');
      if (from) el('div', 'share-hint', words, from);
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
      const row = line(c, c.kind === 'link' ? 'link' : 'film');
      if (!mine(c)) continue;
      const b = el('button', 'press', row);
      b.type = 'button'; b.title = b.ariaLabel = `Take out ${c.title || 'this video'}`;
      b.append(icon('remove'));
      b.addEventListener('click', () => this.on.drop(c.id));
    }
  }
}
