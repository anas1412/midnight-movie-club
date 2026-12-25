/** The subtitles this page draws itself, over the picture: as text and nothing else, since the lines were written by somebody else. */
export class Words {
  readonly el = document.createElement('div');
  private drawn = '[]';

  constructor() { this.el.className = 'film-words'; }

  /** From -1 (small) to 2. */
  set size(size: number) { this.el.dataset.size = String(size); }

  /** What is said now, with `<i>` for what is slanted, at the top of the picture or, as usual, at its foot. */
  say(now: readonly { t: string; top?: boolean }[]): void {
    const key = JSON.stringify(now);
    if (key === this.drawn) return;
    this.drawn = key;
    this.el.replaceChildren();
    for (const top of [true, false]) {
      const said = now.filter((c) => !!c.top === top);
      if (!said.length) continue;
      const box = document.createElement('div');
      box.className = top ? 'top' : 'low';
      let slant = false;
      for (const line of said.map((c) => c.t).join('\n').split('\n')) {
        const row = document.createElement('div'), text = document.createElement('span');
        // Arabic and Hebrew run the other way.
        text.dir = 'auto';
        for (const part of line.split(/(<\/?i>)/)) {
          if (part === '<i>' || part === '</i>') { slant = part === '<i>'; continue; }
          if (!part) continue;
          const words = document.createElement(slant ? 'i' : 'span');
          words.textContent = part;
          text.append(words);
        }
        row.append(text);
        box.append(row);
      }
      this.el.append(box);
    }
  }
}
