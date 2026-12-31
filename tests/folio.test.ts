import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { offersFor, wornFrom } from '../src/characters/catalogue';
import { CAME_AS, RAILS } from '../src/characters/wardrobe';
import { LINES } from '../src/play/counter';
import { Ledger } from '../src/play/ledger';
import { Outfitter } from '../src/play/outfitter';
import { GUESTS, TABS } from '../src/play/outfitter-pages';
import type { Shelf } from '../src/play/ledger-pages';

let written: string[], did: unknown[][];
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 14 }) : k === 'fillText' ? (text: string) => { written.push(text); } : k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ getContext: () => ink }) }); vi.stubGlobal('Image', class { complete = false; naturalWidth = 0; onload = null; src = ''; }); });
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => { written = []; did = []; });
const note = (what: string) => (...how: unknown[]): void => { did.push([what, ...how]); };
const shelf = (more: Partial<Shelf> = {}): Shelf => ({ picked: 'ringmaster', on: false, fits: true, busy: false, coins: 300, owned: [], line: LINES.first, ...more });
const ledger = (): Ledger => new Ledger({ picks: note('picks'), presses: note('presses'), tries: note('tries'), pays: note('pays'), leaves: note('leaves'), rustle: note('rustle'), key: (what) => ({ try: 'E', pay: 'R', back: 'X' })[what] });

it('writes in her ledger what it is, what it costs, what they have, what she says and which key does what', () => {
  const book = ledger(); book.show(shelf(), '');
  for (const text of ['Her ledger', 'You have 300', 'Ringmaster', '1,200', 'Whole outfit', 'Pick a colour', 'E', 'R', 'X', 'Try it on', 'Pay for it', 'Leave the shop']) expect(written, text).toContain(text);
  expect(written.join(' ')).toContain(LINES.first); expect(written).not.toContain('YOURS');
});
it('says nothing about coins to a stranger, and offers the whole outfit beside a piece of it', () => {
  const book = ledger(); book.show(shelf({ coins: null, picked: 'crimson-top-hat' }), ''); expect(written.some((t) => t.startsWith('You have'))).toBe(false); expect(written.join(' ')).toContain('Or the whole Ringmaster for 1,200');
});
it('stamps what is theirs, and asks no price for it', () => { const book = ledger(); book.show(shelf({ owned: ['ringmaster'] }), ''); expect(written.filter((t) => t === 'YOURS').length).toBeGreaterThan(1); expect(written).not.toContain('Pay for it'); expect(written.join(' ')).not.toContain('Or the whole'); });
it('is written again only when something in it changes', () => {
  const book = ledger(); book.show(shelf(), ''); written = []; book.show(shelf(), ''); expect(written).toEqual([]);
  book.show(shelf({ line: LINES.short }), ''); expect(written.join(' ')).toContain(LINES.short); written = []; book.show(shelf({ line: LINES.short, coins: 301 }), ''); expect(written).toContain('You have 301');
});
it('picks with the keys what they walk to, and puts on what they press', () => {
  const book = ledger(); book.show(shelf(), ''); expect(book.press()).toBe(false); book.move('right'); book.move('right'); expect(book.press()).toBe(true);
  expect(did).toEqual([['picks', 'ringmaster'], ['picks', 'phantom'], ['presses', 'phantom']]);
});
it('leafs through her ledger with a rustle, and stops at the covers', () => { const book = ledger(); book.show(shelf(), ''); expect(book.turn(-1)).toBe(false); expect(book.turn(1)).toBe(true); expect(did).toEqual([['rustle']]); });
it('comes up when it is opened, stands in front of the eyes, and is gone when it is closed', () => {
  const book = ledger(), camera = new PerspectiveCamera(52, 16 / 9, 0.08, 120); book.show(shelf(), ''); book.hold(camera, 1, true); expect(book.group.visible).toBe(true); expect(book.group.position.z).toBeCloseTo(-0.3, 2); for (let k = 0; k < 3; k++) book.hold(camera, 1, false); expect(book.group.visible).toBe(false);
});
it('heads the mirror\u2019s catalogue with its tab and its note, and shows its keys', () => {
  const book = new Outfitter({ guest: note('guest'), wear: note('wear'), look: note('look'), done: note('done'), back: note('back'), rustle: note('rustle'), key: (what) => (what === 'done' ? 'R' : 'X') });
  book.show({ guest: 0, busy: false, guests: [{ i: 0, name: 'Fox', who: '' }], rails: RAILS.map((_, rail) => { const offers = offersFor(0, rail); return { offers, worn: wornFrom(offers, CAME_AS, rail) }; }) }, 'Drag the guest');
  for (const text of [TABS[0], TABS[GUESTS], 'Drag the guest', 'Pick a colour', 'As you were', 'Wear these', 'R', 'X']) expect(written, text).toContain(text);
  book.move('right'); book.press(); expect(did[0]).toEqual(['wear', 0, 0]); expect(book.turn(1)).toBe(true); expect(did.at(-1)).toEqual(['rustle']);
});
