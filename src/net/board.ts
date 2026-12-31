import type { Listing, Page } from './directory';
import { NAME_LIMIT } from './protocol';

export const CARDS = 6;
const IN_SIGHT = 5000, IN_THE_HALL = 30000, AFTER_A_LETTER = 300;

export type Standing = 'new' | 'ready' | 'limited' | 'unreachable';
export interface Ask { from: number; find: string }

export class RoomBoard {
  rooms: Listing[] = [];
  total = 0;
  page = 0;
  find = '';
  standing: Standing = 'new';
  private last = -Infinity;
  private typed = 0;
  private waiting = false;
  private asked = 0;
  private shut = '';
  private drawn = '';

  constructor(private look: (ask: Ask) => Promise<Page | 'limited' | 'unreachable'>, private changed: () => void) {}

  get pages(): number { return Math.max(1, Math.ceil(this.total / CARDS)); }

  watch(how: 'near' | 'hall' | 'away', now = Date.now()): void {
    if (how === 'away') return;
    if (this.typed ? now < this.typed : this.waiting || now < this.last + (how === 'near' ? IN_SIGHT : IN_THE_HALL)) return;
    this.ask(now);
  }

  refresh(now = Date.now()): void { this.ask(now); }

  closed(code: string): void {
    this.shut = code;
    const left = this.rooms.filter((r) => r.code !== code);
    this.total -= this.rooms.length - left.length;
    this.rooms = left;
    this.draw();
  }

  open(now = Date.now()): void {
    this.page = 0; this.find = '';
    this.ask(now);
    this.changed();
  }

  turn(by: -1 | 1): void {
    if (this.pages < 2) return;
    this.page = (this.page + by + this.pages) % this.pages;
    this.ask();
  }

  search(text: string, now = Date.now()): void {
    const find = [...text.replace(/\s+/g, ' ').trimStart()].slice(0, NAME_LIMIT).join('');
    if (find === this.find) return;
    this.find = find; this.page = 0; this.asked++;
    this.typed = now + AFTER_A_LETTER;
    this.changed();
  }

  private draw(): void {
    const now = JSON.stringify([this.standing, this.rooms, this.total, this.page, this.find]);
    if (now === this.drawn) return;
    this.drawn = now;
    this.changed();
  }

  private ask(now = Date.now()): void {
    const mine = ++this.asked;
    this.last = now; this.typed = 0; this.waiting = true;
    void this.look({ from: this.page * CARDS, find: this.find.trim() }).then((said) => {
      if (mine !== this.asked) return;
      this.waiting = false;
      if (typeof said === 'string') this.standing = said;
      else {
        const open = said.rooms.filter((r) => r.code !== this.shut);
        this.standing = 'ready'; this.rooms = open.slice(0, CARDS); this.total = said.total - (said.rooms.length - open.length);
        if (!said.rooms.length && this.page >= this.pages) { this.page = this.pages - 1; this.ask(); return; }
      }
      this.draw();
    });
  }
}
