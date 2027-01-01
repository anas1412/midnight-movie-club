import { beforeEach, describe, expect, it } from 'vitest';
import { RoomBoard, type Ask } from '../src/net/board';
import type { Listing, Page } from '../src/net/directory';

const cards = (n: number, from = 0): Listing[] => Array.from({ length: n }, (_, i) => ({ code: `AAAA${from + i}`, host: `Host ${from + i}`, guests: 1, showing: false, about: '' }));
let asks: Ask[], answers: ((p: Page | 'limited' | 'unreachable') => void)[], drawn: number, b: RoomBoard;
const answer = async (p: Page | 'limited' | 'unreachable', which = answers.length - 1): Promise<void> => { answers[which](p); await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => { asks = []; answers = []; drawn = 0; b = new RoomBoard((a) => { asks.push(a); return new Promise((r) => { answers.push(r); }); }, () => { drawn++; }); });

describe('the board of public rooms', () => {
  it('asks nobody while no one is in the hall, now and then for whoever is, and every five seconds for someone close enough to read it', async () => {
    const none = { rooms: [], total: 0 };
    b.watch('away', 0); expect(asks).toHaveLength(0);
    b.watch('hall', 0); await answer(none); b.watch('hall', 29_999); expect(asks).toHaveLength(1); b.watch('hall', 30_000); await answer(none); expect(asks).toHaveLength(2);
    b.watch('near', 34_999); expect(asks).toHaveLength(2); b.watch('near', 35_000); await answer(none); expect(asks).toHaveLength(3);
    b.open(37_000); await answer(none); b.watch('near', 41_999); expect(asks).toHaveLength(4); b.watch('near', 42_000); expect(asks).toHaveLength(5);
  });
  it('waits for a slow answer instead of asking over it, so that a server that hangs is said to be unreachable', async () => {
    b.watch('near', 0); b.watch('near', 5500); expect(asks).toHaveLength(1);
    await answer('unreachable'); expect(b.standing).toBe('unreachable'); b.watch('near', 6000); expect(asks).toHaveLength(2);
  });
  it('shows a room that has just gone on the list without waiting for its next look, on the page and for the name it was at', async () => {
    b.watch('near', 0); await answer({ rooms: [], total: 0 }); b.refresh(100); expect(asks).toHaveLength(2);
    await answer({ rooms: cards(1), total: 1 }); expect(b.rooms).toHaveLength(1); expect(drawn).toBe(2);
    b.search('ho', 200); b.watch('near', 500); await answer({ rooms: cards(6), total: 12 }); b.turn(1); b.refresh(600);
    expect(asks.at(-1)).toEqual({ from: 6, find: 'ho' });
  });
  it('takes down a room at once when its host closes it here, though the list still names it for a moment', async () => {
    b.open(0); await answer({ rooms: cards(3), total: 8 }); b.closed('AAAA1'); expect(b.rooms.map((r) => r.code)).toEqual(['AAAA0', 'AAAA2']); expect(b.total).toBe(7); expect(drawn).toBe(3);
    b.watch('near', 5000); await answer({ rooms: cards(3), total: 8 }); expect(b.rooms.map((r) => r.code)).toEqual(['AAAA0', 'AAAA2']); expect(b.total).toBe(7);
    b.watch('near', 10_000); await answer({ rooms: [cards(3)[0], cards(3)[2]], total: 7 }); expect(b.total).toBe(7);
  });
  it('is not painted again when nothing on it has changed', async () => {
    b.open(0); await answer({ rooms: cards(2), total: 2 }); expect(drawn).toBe(2);
    b.watch('near', 5000); await answer({ rooms: cards(2), total: 2 }); expect(drawn).toBe(2);
    b.watch('near', 10_000); await answer({ rooms: cards(2).map((r) => ({ ...r, guests: 2 })), total: 2 }); expect(drawn).toBe(3);
  });
  it('shows what came, and says when nothing did', async () => {
    expect(b.standing).toBe('new'); b.open(0); await answer({ rooms: cards(2), total: 2 });
    expect([b.standing, b.rooms.length, b.total, b.pages]).toEqual(['ready', 2, 2, 1]); expect(drawn).toBe(2);
    b.watch('near', 10_000); await answer('unreachable'); expect(b.standing).toBe('unreachable'); expect(b.rooms).toHaveLength(2); expect(drawn).toBe(3);
  });
  it('turns its pages round and round, asking for one page alone', async () => {
    b.open(0); await answer({ rooms: cards(6), total: 13 }); expect(b.pages).toBe(3);
    b.turn(1); expect(asks.at(-1)).toEqual({ from: 6, find: '' }); await answer({ rooms: cards(6, 6), total: 13 });
    b.turn(1); expect(asks.at(-1)!.from).toBe(12); b.turn(1); expect(asks.at(-1)!.from).toBe(0); b.turn(-1); expect(asks.at(-1)!.from).toBe(12);
  });
  it('has no pages to turn when all of it fits on one', async () => {
    b.open(0); await answer({ rooms: cards(6), total: 6 }); b.turn(1); expect(b.page).toBe(0); expect(asks).toHaveLength(1);
  });
  it('goes back to the last page there is when the rooms on this one have closed', async () => {
    b.open(0); await answer({ rooms: cards(6), total: 13 }); b.turn(-1); await answer({ rooms: [], total: 7 });
    expect(b.page).toBe(1); expect(asks.at(-1)!.from).toBe(6); await answer({ rooms: cards(1, 6), total: 7 }); expect(b.rooms).toHaveLength(1);
  });
  it('shows the answer to the last question, though an older one comes after it', async () => {
    b.open(0); await answer({ rooms: cards(6), total: 12 }); b.turn(1); b.turn(1); await answer({ rooms: cards(1), total: 12 }, 2); await answer({ rooms: cards(3), total: 12 }, 1);
    expect(b.rooms).toHaveLength(1);
  });
  it('looks for a host once the typing pauses, from the first page, and starts afresh the next time', async () => {
    b.open(0); await answer({ rooms: cards(6), total: 12 }); b.turn(1); await answer({ rooms: cards(6), total: 12 });
    b.search(' e', 1000); b.search('ed', 1100); expect(asks).toHaveLength(2); b.watch('near', 1399); expect(asks).toHaveLength(2);
    b.watch('near', 1400); expect(asks.at(-1)).toEqual({ from: 0, find: 'ed' }); expect(asks).toHaveLength(3);
    b.search('ed', 1500); b.watch('near', 1900); expect(asks).toHaveLength(3);
    b.search('ed ', 2000); expect(b.find).toBe('ed '); b.watch('near', 2300); expect(asks.at(-1)!.find).toBe('ed');
    b.search('x'.repeat(40), 3000); expect(b.find).toHaveLength(14);
    b.open(4000); expect(b.find).toBe(''); expect(asks.at(-1)).toEqual({ from: 0, find: '' });
  });
  it('drops the answer to a name that is no longer the one typed', async () => {
    b.open(0); b.search('ed', 100); await answer({ rooms: cards(3), total: 3 }, 0); expect(b.rooms).toHaveLength(0);
  });
});
