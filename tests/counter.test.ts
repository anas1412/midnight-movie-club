import { beforeEach, describe, expect, it } from 'vitest';
import type { Action } from '../src/core/bindings';
import { WARES, type WareId } from '../src/characters/pieces';
import { ABOUT, Counter, LINES } from '../src/play/counter';

let counter: Counter, owned: Set<WareId>, wearing: string | null, kept: string[], signedIn: boolean, answer: 'sold' | 'short' | 'no answer', asked: WareId[], paidFor: string[], wait: Promise<void> | null, tooSmall: WareId | null;
const [first, second, third] = WARES.map((w) => w.id);
const press = async (...actions: Action[]): Promise<void> => { for (const a of actions) counter.act(a); await new Promise((r) => setTimeout(r)); };
beforeEach(() => {
  owned = new Set(); wearing = null; kept = []; signedIn = true; answer = 'sold'; asked = []; paidFor = []; wait = null; tooSmall = null;
  counter = new Counter({
    signedIn: () => signedIn, owns: (w) => owned.has(w.id), fits: (w) => w.id !== tooSmall, says: () => {}, sold: (w) => { paidFor.push(w.id); },
    buys: async (id) => { asked.push(id); await wait; if (answer === 'sold') owned.add(id); return answer; },
    tries: (w) => { wearing = w?.id ?? null; }, keeps: (w) => { kept.push(w.id); wearing = w.id; },
  });
});

describe('the counter of the spider\u2019s shop', () => {
  it('does nothing until somebody is at it, and greets a known face otherwise than a new one', () => {
    expect(counter.act('interact')).toBe(false); counter.pick(second); counter.press(second); expect([counter.ware.id, wearing]).toEqual([first, null]);
    counter.enter(); expect(counter.line).toBe(LINES.first); counter.leave(); counter.enter(); expect(counter.line).toBe(LINES.again);
  });
  it('has something of its own to say about everything it sells', () => {
    counter.enter(); for (const { id } of WARES.slice(1)) { counter.pick(id); expect(counter.ware.id).toBe(id); expect(counter.line).toBe(ABOUT[id]); }
    expect(new Set(Object.values(ABOUT)).size).toBe(WARES.length);
  });
  it('lets anybody try a thing on, change it for the next one, and leaves with it on nobody', async () => {
    signedIn = false; counter.enter(); await press('interact'); expect(wearing).toBe(first);
    counter.pick(second); expect(wearing).toBe(second); await press('interact'); expect(wearing).toBeNull();
    await press('interact'); expect(counter.act('drop')).toBe(true); expect(counter.open).toBe(true); expect(counter.act('jump')).toBe(true); expect([wearing, counter.open, kept]).toEqual([null, false, []]);
  });
  it('puts on what is pressed in the ledger, and takes it off when it is pressed again', () => {
    counter.enter(); counter.press(second); expect([wearing, counter.line]).toEqual([second, ABOUT[second]]); counter.press(third); expect(wearing).toBe(third); counter.press(third); expect([wearing, counter.on]).toEqual([null, false]);
  });
  it('does not squeeze anybody into what is not cut for them, and still sells it to them', async () => {
    tooSmall = second; counter.enter(); counter.press(second); expect([wearing, counter.on, counter.line]).toEqual([null, false, LINES.unfit]);
    counter.press(third); counter.pick(second); expect([wearing, counter.on]).toEqual([null, false]);
    await press('use'); expect([asked, paidFor, kept, counter.on]).toEqual([[second], [second], [], false]);
  });
  it('sells a thing, puts it on them for good and takes no second payment', async () => {
    counter.enter(); await press('use'); expect([asked, kept, paidFor, wearing]).toEqual([[first], [first], [first], first]); expect([counter.line, counter.on]).toEqual([LINES.sold, true]);
    await press('use'); expect(asked).toHaveLength(1); expect(counter.line).toBe(LINES.yours);
  });
  it('takes one payment, however often they press while she counts', async () => {
    let done = (): void => {}; wait = new Promise((r) => { done = r; });
    counter.enter(); await press('use', 'use'); counter.pick(second); counter.press(second); expect(counter.act('interact')).toBe(true); expect([counter.line, wearing, asked.length, counter.ware.id]).toEqual([LINES.counting, null, 1, first]); done(); await press(); expect(kept).toEqual([first]);
  });
  it('still gives them what they paid for when they walk away while she counts', async () => {
    let done = (): void => {}; wait = new Promise((r) => { done = r; });
    counter.enter(); await press('use', 'jump'); expect(counter.open).toBe(false); done(); await press(); expect(kept).toEqual([first]); expect(counter.on).toBe(false);
  });
  it('says why it does not sell: no name, too few coins, or no answer', async () => {
    counter.enter(); signedIn = false; await press('use'); expect([asked.length, counter.line]).toEqual([0, LINES.stranger]);
    signedIn = true; answer = 'short'; await press('use'); expect(counter.line).toBe(LINES.short); answer = 'no answer'; await press('use'); expect(counter.line).toBe(LINES.stuck); expect([kept, paidFor]).toEqual([[], []]);
  });
  it('puts on what is already theirs without asking for coins', () => { owned.add(second); counter.enter(); counter.press(second); expect([kept, asked, counter.line]).toEqual([[second], [], LINES.yours]); });
});
