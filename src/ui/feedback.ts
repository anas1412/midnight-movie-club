import { MOST_PICTURES, MOST_WORDS, sendFeedback, shrink, whyNot } from '../net/feedback';
import { icon } from './icons';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  parent.append(e);
  return e;
};

export class FeedbackBox {
  private shade: HTMLElement;
  private words: HTMLTextAreaElement;
  private reply: HTMLInputElement;
  private shelf: HTMLElement;
  private more: HTMLButtonElement;
  private note: HTMLElement;
  private go: HTMLButtonElement;
  private pictures: { blob: Blob; url: string }[] = [];
  private busy = false;
  open = false;

  constructor(private parent: HTMLElement, private name: () => string, private sent: () => void) {
    this.shade = el('div', 'share-shade', parent);
    this.shade.addEventListener('click', (e) => { if (e.target === this.shade) this.close(); });
    const box = el('div', 'box share-box', this.shade);
    box.setAttribute('role', 'dialog');
    box.ariaLabel = 'Send feedback';
    const top = el('div', 'row share-top', box);
    el('span', 'share-title', top, 'Send feedback');
    this.press(top, 'Close', () => this.close(), 'Esc');

    this.words = el('textarea', 'share-field feedback-words', box);
    this.words.maxLength = MOST_WORDS; this.words.rows = 6;
    this.words.placeholder = 'What went wrong, or what would you like to see?';
    this.words.ariaLabel = 'Your feedback';

    this.shelf = el('div', 'feedback-shelf', box);
    const files = el('input', 'off', box);
    files.type = 'file'; files.multiple = true; files.accept = 'image/*';
    files.addEventListener('change', () => { const chosen = [...files.files ?? []]; files.value = ''; void this.add(chosen); });
    this.more = el('button', 'item press', this.shelf);
    this.more.type = 'button';
    this.more.append(icon('image'), 'Add a picture');
    this.more.addEventListener('click', () => files.click());
    el('div', 'share-hint', box, `Up to ${MOST_PICTURES} pictures. You can paste them too`);

    const line = el('label', 'feedback-reply', box);
    el('span', '', line, 'Your email, if you would like an answer');
    this.reply = el('input', 'share-field', line);
    this.reply.type = 'email'; this.reply.maxLength = 254; this.reply.autocomplete = 'email'; this.reply.placeholder = 'Optional';

    const foot = el('div', 'share-foot', box);
    this.note = el('div', 'share-tell', foot);
    this.note.setAttribute('role', 'status');
    this.go = this.press(foot, 'Send', () => void this.submit());
    this.go.classList.add('lit');
    el('div', 'share-hint', box, 'Your name in the game, your browser and the size of its window go with it');

    for (const field of [this.words, this.reply]) field.addEventListener('input', () => this.say(''));
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.code === 'Escape') this.close();
      else if (e.key === 'Enter' && e.target === this.reply) void this.submit();
      else return;
      e.preventDefault();
    }, true);
    addEventListener('paste', (e) => {
      const pasted = this.open ? [...e.clipboardData?.files ?? []].filter((f) => f.type.startsWith('image/')) : [];
      if (!pasted.length) return;
      e.preventDefault();
      void this.add(pasted);
    });
  }

  private press(parent: HTMLElement, text: string, press: () => void, key = ''): HTMLButtonElement {
    const b = el('button', 'item press', parent);
    b.type = 'button';
    el('span', '', b, text);
    if (key) el('kbd', 'key', b, key);
    b.addEventListener('click', press);
    return b;
  }

  private say(text: string, wrong = false): void {
    this.note.textContent = text;
    this.note.classList.toggle('lit', wrong);
  }

  private async add(files: File[]): Promise<void> {
    if (this.busy) return;
    this.say('');
    for (const file of files) {
      if (this.pictures.length >= MOST_PICTURES) { this.say(`${MOST_PICTURES} pictures at most`, true); return; }
      const blob = await shrink(file);
      if (!blob) { this.say(`${file.name || 'That file'} could not be read as a picture`, true); continue; }
      if (this.pictures.length >= MOST_PICTURES) return;
      this.pictures.push({ blob, url: URL.createObjectURL(blob) });
      this.draw();
    }
  }

  private draw(): void {
    this.shelf.replaceChildren();
    this.pictures.forEach((p, i) => {
      const b = el('button', 'press feedback-picture', this.shelf);
      b.type = 'button'; b.title = b.ariaLabel = `Take out picture ${i + 1}`;
      const img = el('img', '', b);
      img.src = p.url; img.alt = '';
      b.append(icon('remove'));
      b.addEventListener('click', () => { if (this.busy) return; URL.revokeObjectURL(p.url); this.pictures = this.pictures.filter((x) => x !== p); this.draw(); });
    });
    if (this.pictures.length < MOST_PICTURES) this.shelf.append(this.more);
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    const wrong = whyNot(this.words.value, this.reply.value);
    if (wrong) { this.say(wrong, true); return; }
    this.hold(true);
    this.say('Sending');
    const why = await sendFeedback({ text: this.words.value, reply: this.reply.value, name: this.name(), pictures: this.pictures.map((p) => p.blob) });
    this.hold(false);
    this.say(why, true);
    if (why) return;
    for (const p of this.pictures) URL.revokeObjectURL(p.url);
    this.pictures = [];
    this.words.value = '';
    this.draw();
    this.close();
    this.sent();
  }

  private hold(on: boolean): void {
    this.busy = on;
    this.go.disabled = this.words.readOnly = this.reply.readOnly = on;
  }

  show(): void {
    this.open = true;
    this.shade.classList.add('on');
    this.parent.classList.add('writing-in');
    this.words.focus();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.shade.classList.remove('on');
    this.parent.classList.remove('writing-in');
    (document.activeElement as HTMLElement | null)?.blur();
  }
}
