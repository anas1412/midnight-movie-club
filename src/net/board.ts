import type { Listing, Page } from './directory';
import { NAME_LIMIT } from './protocol';

export const CARDS = 6;
const WHILE_READ = 10000, WHILE_NEAR = 30000, AFTER_A_LETTER = 300;

export type Standing = 'new' | 'ready' | 'limited' | 'unreachable';
export interface Ask { from: number; find: string }

export class RoomBoard {
  rooms: Listing[] = [];
  total = 0;
  page = 0;
  find = '';
  standing: Standing = 'new';
  private due = 0;
  private asked = 0;

  constructor(private look: (ask: Ask) => Promise<Page | 'limited' | 'unreachable'>, private changed: () => void) {}

  get pages(): number { return Math.max(1, Math.ceil(this.total / CARDS)); }

  watch(how: 'reading' | 'near' | 'away', now = Date.now()): void {
    if (how === 'away' || now < this.due) return;
    this.due = now + (how === 'reading' ? WHILE_READ : WHILE_NEAR);
    this.ask();
  }

  open(now = Date.now()): void {
    this.page = 0; this.find = '';
    this.due = now + WHILE_READ;
    this.ask();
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
    this.due = now + AFTER_A_LETTER;
    this.changed();
  }

  private ask(): void {
    const mine = ++this.asked;
    void this.look({ from: this.page * CARDS, find: this.find.trim() }).then((said) => {
      if (mine !== this.asked) return;
      if (typeof said === 'string') this.standing = said;
      else {
        this.standing = 'ready'; this.rooms = said.rooms.slice(0, CARDS); this.total = said.total;
        if (!said.rooms.length && this.page >= this.pages) { this.page = this.pages - 1; this.ask(); return; }
      }
      this.changed();
    });
  }
}
