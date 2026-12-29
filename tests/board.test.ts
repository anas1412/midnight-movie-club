import { beforeEach, describe, expect, it } from 'vitest';
import { RoomBoard, type Ask } from '../src/net/board';
import type { Listing, Page } from '../src/net/directory';

const cards = (n: number, from = 0): Listing[] => Array.from({ length: n }, (_, i) => ({ code: `AAAA${from + i}`, host: `Host ${from + i}`, guests: 1, showing: false }));
let asks: Ask[], answers: ((p: Page | 'limited' | 'unreachable') => void)[], drawn: number, b: RoomBoard;
const answer = async (p: Page | 'limited' | 'unreachable', which = answers.length - 1): Promise<void> => { answers[which](p); await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => { asks = []; answers = []; drawn = 0; b = new RoomBoard((a) => { asks.push(a); return new Promise((r) => { answers.push(r); }); }, () => { drawn++; }); });

describe('the board of public rooms', () => {
  it('asks nobody while no one is near, now and then for a passer-by, and more often for a reader', () => {
    b.watch('away', 0); expect(asks).toHaveLength(0);
    b.watch('near', 0); b.watch('near', 29_999); expect(asks).toHaveLength(1); b.watch('near', 30_000); expect(asks).toHaveLength(2);
    b.open(40_000); expect(asks).toHaveLength(3); b.watch('reading', 49_999); expect(asks).toHaveLength(3); b.watch('reading', 50_000); b.watch('reading', 59_999); expect(asks).toHaveLength(4); b.watch('reading', 60_000); expect(asks).toHaveLength(5);
  });
  it('shows what came, and says when nothing did', async () => {
    expect(b.standing).toBe('new'); b.open(0); await answer({ rooms: cards(2), total: 2 });
    expect([b.standing, b.rooms.length, b.total, b.pages]).toEqual(['ready', 2, 2, 1]); expect(drawn).toBe(2);
    b.watch('reading', 10_000); await answer('unreachable'); expect(b.standing).toBe('unreachable'); expect(b.rooms).toHaveLength(2); expect(drawn).toBe(3);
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
    b.search(' e', 1000); b.search('ed', 1100); expect(asks).toHaveLength(2); b.watch('reading', 1399); expect(asks).toHaveLength(2);
    b.watch('reading', 1400); expect(asks.at(-1)).toEqual({ from: 0, find: 'ed' }); expect(asks).toHaveLength(3);
    b.search('ed', 1500); b.watch('reading', 1900); expect(asks).toHaveLength(3);
    b.search('ed ', 2000); expect(b.find).toBe('ed '); b.watch('reading', 2300); expect(asks.at(-1)!.find).toBe('ed');
    b.search('x'.repeat(40), 3000); expect(b.find).toHaveLength(14);
    b.open(4000); expect(b.find).toBe(''); expect(asks.at(-1)).toEqual({ from: 0, find: '' });
  });
  it('drops the answer to a name that is no longer the one typed', async () => {
    b.open(0); b.search('ed', 100); await answer({ rooms: cards(3), total: 3 }, 0); expect(b.rooms).toHaveLength(0);
  });
});
