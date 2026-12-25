import { icon } from './icons';

export interface Person {
  /** Which guest of the cast they play. */
  i: number;
  name: string;
  /** The guest's own name, for their portrait (public/faces). */
  guest: string;
  host: boolean;
  you: boolean;
  volume: number;
  muted: boolean;
}

/** A volume slider, 0..1. Its filled part follows `--at`. */
export function slider(label: string, change: (volume: number) => void): HTMLInputElement {
  const s = document.createElement('input');
  s.type = 'range'; s.className = 'slider'; s.min = '0'; s.max = '100'; s.step = '5';
  s.ariaLabel = label;
  s.addEventListener('input', () => { s.style.setProperty('--at', `${s.value}%`); change(Number(s.value) / 100); });
  return s;
}

/**
 * Everyone else in the room, in the menu: their face, their name, and how loud they are for you.
 * All the way down is silent. It changes what you hear and nobody else.
 */
export class People {
  private root: HTMLElement;
  private rows = new Map<number, HTMLElement>();

  constructor(parent: HTMLElement, private change: (i: number, volume: number, muted: boolean) => void, private give: (i: number) => void,
    /** Hands the remote to guest `i`, or takes it back. */
    private hand: (i: number | null) => void) {
    this.root = document.createElement('div');
    this.root.className = 'people';
    parent.appendChild(this.root);
  }

  /**
   * `hosting`: this browser hosts the room, so each other person gets a crown that hands it to them.
   * `remote`: a film is on. Whoever has its remote is marked, and if the person here `may`, they hand it on or take it back with it.
   */
  show(list: Person[], hosting = false, remote: { holder: number; may: boolean } | null = null): void {
    this.root.replaceChildren();
    this.rows.clear();
    for (const p of list) {
      if (p.you) continue;
      const row = document.createElement('div');
      row.className = 'row person';
      const face = document.createElement('img');
      face.className = 'face'; face.alt = ''; face.src = `${import.meta.env.BASE_URL}faces/${p.guest.toLowerCase()}.jpg`;
      const name = document.createElement('span');
      name.className = 'volume-of';
      name.textContent = p.name;
      const volume = slider(`Volume of ${p.name}`, (v) => this.change(p.i, v, false));
      volume.value = String(p.muted ? 0 : Math.round(p.volume * 100));
      volume.style.setProperty('--at', `${volume.value}%`);
      row.append(face, name, volume);
      if (remote && (remote.may || remote.holder === p.i)) {
        const has = remote.holder === p.i, mark = remote.may ? document.createElement('button') : icon('remote');
        mark.classList.add('crown');
        mark.classList.toggle('lit', has);
        mark.title = has ? `${p.name} has the remote${remote.may ? '. Take it back' : ''}` : `Give ${p.name} the remote`;
        if (mark instanceof HTMLButtonElement) {
          mark.type = 'button'; mark.classList.add('press'); mark.ariaLabel = mark.title;
          mark.append(icon('remote'));
          mark.addEventListener('click', () => { mark.blur(); this.hand(has ? null : p.i); });
        }
        row.append(mark);
      }
      if (hosting) {
        const crown = document.createElement('button');
        crown.type = 'button'; crown.className = 'press crown';
        crown.title = `Make ${p.name} the host`;
        crown.ariaLabel = crown.title;
        crown.append(icon('crown'));
        crown.addEventListener('click', () => { crown.blur(); this.give(p.i); });
        row.append(crown);
      } else if (p.host) {
        const crown = icon('crown');
        crown.classList.add('crown', 'lit');
        crown.title = `${p.name} is the host`;
        row.append(crown);
      }
      this.rows.set(p.i, row);
      this.root.appendChild(row);
    }
  }

  /** Lights up whoever is speaking. */
  speaking(i: number, on: boolean): void {
    this.rows.get(i)?.classList.toggle('lit', on);
  }
}
