import { beforeEach, describe, expect, it } from 'vitest';
import type { Action } from '../src/core/bindings';
import { PIECES, type PieceId } from '../src/characters/pieces';
import { ABOUT, Counter, LINES } from '../src/play/counter';

let counter: Counter, owned: Set<PieceId>, wearing: string | null, kept: string[], signedIn: boolean, answer: 'sold' | 'short' | 'no answer', asked: PieceId[], paidFor: string[], wait: Promise<void> | null;
const press = async (...actions: Action[]): Promise<void> => { for (const a of actions) counter.act(a); await new Promise((r) => setTimeout(r)); };
const does = (): string[] => counter.ticket.keys.map(([, says]) => says);
beforeEach(() => {
  owned = new Set(); wearing = null; kept = []; signedIn = true; answer = 'sold'; asked = []; paidFor = []; wait = null;
  counter = new Counter({
    signedIn: () => signedIn, owns: (p) => owned.has(p), says: () => {}, sold: (p) => { paidFor.push(p.id); },
    buys: async (p) => { asked.push(p); await wait; if (answer === 'sold') owned.add(p); return answer; },
    tries: (p) => { wearing = p?.id ?? null; }, keeps: (p) => { kept.push(p.id); wearing = p.id; },
  });
});

describe('the counter under the stairs', () => {
  it('does nothing until its door is open, and greets a known face otherwise than a new one', async () => {
    expect(counter.act('interact')).toBe(false); counter.enter(); expect(counter.ticket.line).toBe(LINES.first); expect(does()).toEqual(['See another', 'Try it on', 'Pay for it', 'Leave']);
    counter.leave(); counter.enter(); expect(counter.ticket.line).toBe(LINES.again);
  });
  it('shows every piece once around, both ways, each with something to say about it', async () => {
    counter.enter(); const seen = [counter.piece.id];
    for (const _ of PIECES.slice(1)) { await press('right'); seen.push(counter.piece.id); expect(counter.ticket.line).toBe(ABOUT[counter.piece.id]); }
    expect(new Set(seen).size).toBe(PIECES.length); await press('right'); expect(counter.piece.id).toBe(seen[0]); await press('left'); expect(counter.piece.id).toBe(seen.at(-1));
  });
  it('lets anybody try a piece on, change it for the next one, and leaves with it on nobody', async () => {
    signedIn = false; counter.enter(); await press('interact'); expect(wearing).toBe(PIECES[0].id); expect(does()).toContain('Take it off');
    await press('right'); expect(wearing).toBe(PIECES[1].id); await press('interact'); expect(wearing).toBeNull();
    await press('interact'); expect(counter.act('drop')).toBe(true); expect(wearing).toBeNull(); expect(counter.open).toBe(false); expect(kept).toEqual([]);
  });
  it('sells a piece, puts it on them for good and takes no second payment', async () => {
    counter.enter(); await press('use'); const [{ id }] = PIECES;
    expect([asked, kept, paidFor, wearing]).toEqual([[id], [id], [id], id]); expect(counter.ticket).toMatchObject({ paid: true, line: LINES.sold }); expect(does()).toEqual(['See another', 'Take it off', 'Leave']);
    await press('use'); expect(asked).toHaveLength(1); expect(counter.ticket.line).toBe(LINES.yours);
  });
  it('takes one payment, however often they press while she counts', async () => {
    let done = (): void => {}; wait = new Promise((r) => { done = r; });
    counter.enter(); await press('use', 'use', 'right'); expect(counter.act('interact')).toBe(true); expect(counter.ticket.line).toBe(LINES.counting); expect(wearing).toBeNull(); expect(asked).toHaveLength(1); expect(counter.piece).toBe(PIECES[0]); done(); await press(); expect(kept).toEqual([PIECES[0].id]);
  });
  it('still gives them what they paid for when they walk away while she counts', async () => {
    let done = (): void => {}; wait = new Promise((r) => { done = r; });
    counter.enter(); await press('use', 'drop'); expect(counter.open).toBe(false); done(); await press(); expect(kept).toEqual([PIECES[0].id]); expect(counter.on).toBe(false);
  });
  it('says why it does not sell: no name, too few coins, or no answer', async () => {
    counter.enter(); signedIn = false; await press('use'); expect([asked.length, counter.ticket.line]).toEqual([0, LINES.stranger]);
    signedIn = true; answer = 'short'; await press('use'); expect(counter.ticket.line).toBe(LINES.short); answer = 'no answer'; await press('use'); expect(counter.ticket.line).toBe(LINES.stuck);
    expect([kept, paidFor, counter.ticket.paid]).toEqual([[], [], false]);
  });
  it('puts on what is already theirs without asking for coins', async () => {
    owned.add(PIECES[1].id); counter.enter(); await press('right'); expect(does()).toEqual(['See another', 'Put it on', 'Leave']); await press('interact'); expect(kept).toEqual([PIECES[1].id]); expect(asked).toEqual([]);
  });
});
