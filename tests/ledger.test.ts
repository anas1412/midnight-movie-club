import { describe, expect, it } from 'vitest';
import { WARES, WHOLE, type WareId } from '../src/characters/pieces';
import { CAST } from '../src/characters/cast';
import { wareCard } from '../src/characters/catalogue';
import { CAME_AS, dressed, isLook, lookIn, offered } from '../src/characters/wardrobe';
import { found, layLedger, paidFor, SHELVES, type Shelf } from '../src/play/ledger-pages';
import { ABOUT, LINES } from '../src/play/counter';
import { wrapped } from '../src/play/ledger';
import { HIGH, PER_PAGE, WIDE, type Place, type Spot } from '../src/play/outfitter-pages';
import { OUTFITS, SINGLES } from '../server/pieces.js';

const printed = Object.keys(import.meta.glob('../public/catalogue/*')).map((path) => path.split('/').pop()!.replace('.webp', ''));
const START: Place = { tab: 0, kind: '', hue: '', spread: 0 }, shelf = (more: Partial<Shelf> = {}): Shelf => ({ picked: 'ringmaster', on: false, fits: true, busy: false, coins: 0, owned: [], line: '', ...more });
const page = (s: Shelf, at: Partial<Place> = {}) => layLedger(s, { ...START, ...at }, (t) => t.length * 16), wares = (spots: Spot[]): Spot[] => spots.filter((s) => s.deed.do === 'ware'), has = (spots: Spot[], what: string): Spot | undefined => spots.find((s) => s.deed.do === what);
const ware = (id: WareId) => WARES.find((w) => w.id === id)!;

describe('her ledger', () => {
  it('prints everything she sells once, with its picture and its price', () => {
    const seen: Spot[] = [], { of } = page(shelf()); for (let spread = 0; spread < of; spread++) seen.push(...wares(page(shelf(), { spread }).spots));
    expect(seen.map((s) => s.text).sort()).toEqual(WARES.map((w) => w.name).sort()); expect(seen.map((s) => s.price).sort()).toEqual(WARES.map((w) => w.price).sort()); for (const s of seen) expect(printed, s.text).toContain(s.picture);
  });
  it('has something on every shelf, and each thing on one shelf only', () => { const all = SHELVES.slice(1).flatMap((_, k) => { const on = found(shelf(), { ...START, tab: k + 1 }); expect(on.length, SHELVES[k + 1]).toBeGreaterThan(1); return on; }); expect(all.length).toBe(WARES.length); expect(new Set(all).size).toBe(WARES.length); });
  it('sifts by purse, by what is theirs and by colour, and offers no sift that finds nothing', () => {
    const s = shelf({ coins: 300, owned: ['black-rose'] }), can = found(s, { ...START, kind: 'can' }); expect(can.length).toBeGreaterThan(2); for (const w of can) { expect(w.price).toBeLessThanOrEqual(300); expect(w.id).not.toBe('black-rose'); }
    expect(can.map((w) => w.id)).toContain('gold-chain'); expect(found(s, { ...START, kind: 'mine' }).map((w) => w.id)).toEqual(['black-rose']); for (const w of found(s, { ...START, hue: 'green' })) expect(wareCard(w).hue).toBe('green');
    for (const { deed, off, on } of page(shelf(), { tab: 2 }).spots) if (deed.do === 'hue' || deed.do === 'kind') expect(off || on || found(shelf(), { ...START, tab: 2, ...(deed.do === 'hue' ? { hue: deed.hue } : { kind: deed.kind }) }).length > 0).toBe(true);
    expect(page(shelf()).spots.find((o) => o.deed.do === 'kind' && o.deed.kind === 'mine')!.off).toBe(true);
  });
  it('counts a single thing as theirs once they have the whole outfit, and not the other way round', () => { expect(paidFor(ware('crimson-top-hat'), ['ringmaster'])).toBe(true); expect(paidFor(ware('ringmaster'), ['crimson-top-hat', 'ringmaster-tailcoat'])).toBe(false); expect(paidFor(ware('ivory-top-hat'), ['ringmaster'])).toBe(false); });
  it('asks no coins for what is theirs, and nothing at all while she counts', () => {
    expect(has(page(shelf()).spots, 'pay')).toBeDefined(); const mine = page(shelf({ owned: ['ringmaster'] })).spots; expect(has(mine, 'pay')).toBeUndefined(); expect(has(mine, 'try')!.text).toBe('Put it on'); expect(wares(mine)[0]).toMatchObject({ paid: true, under: '' });
    const { spots } = page(shelf({ busy: true })); expect([...wares(spots), has(spots, 'pay')!, has(spots, 'try')!].every((s) => s.off)).toBe(true); expect(has(page(shelf({ fits: false })).spots, 'try')!.off).toBe(true);
  });
  it('keeps every spot on its page and clear of the others', () => {
    for (let tab = 0; tab < SHELVES.length; tab++) { const { spots } = page(shelf({ coins: 5000 }), { tab }), flat = spots.filter((s) => s.page < 2); for (const s of flat) { expect(s.left).toBeGreaterThanOrEqual(s.page * WIDE); expect(s.right, s.text).toBeLessThanOrEqual((s.page + 1) * WIDE); expect(s.bottom).toBeLessThanOrEqual(HIGH); for (const o of flat) if (o !== s) expect(Math.min(o.right, s.right) - Math.max(o.left, s.left) > 1 && Math.min(o.bottom, s.bottom) - Math.max(o.top, s.top) > 1, `${s.id} ${o.id}`).toBe(false); } }
  });
  it('turns pages only where there are more', () => { expect(wares(page(shelf()).spots)).toHaveLength(PER_PAGE); expect(has(page(shelf(), { tab: 1 }).spots, 'turn')).toBeUndefined(); expect(page(shelf(), { spread: 99 }).spread).toBe(page(shelf()).of - 1); });
  it('has room on the page for all her lines', () => { for (const line of [...Object.values(LINES), ...Object.values(ABOUT)]) expect(wrapped(line, 750, (t) => t.length * 25).length, line).toBeLessThanOrEqual(4); });
});

describe('what she sells', () => {
  it('costs less as a whole than in parts', () => { for (const w of WARES.filter((o) => o.rail === WHOLE)) { const parts = WARES.filter((o) => o !== w && o.of === w.id); if (parts.length) expect(parts.reduce((n, p) => n + p.price, 0), w.name).toBeGreaterThan(w.price); } expect(Object.keys({ ...OUTFITS, ...SINGLES })).toEqual(WARES.map((w) => w.id)); });
  it('changes only the one thing, on every guest it fits, and is at the mirror only once it is paid for', () => {
    CAST.forEach((make, i) => { const { name } = make(), she = name === 'Rabbit' || name === 'Cat'; for (const w of WARES.filter((o) => o.rail !== WHOLE)) {
      const look = lookIn(i, w, CAME_AS); if (!look) { expect(she, `${name} ${w.name}`).toBe(false); expect(['gold-heels', 'black-pearls']).toContain(w.id); continue; }
      expect(isLook(look)).toBe(true); expect(look.filter((n) => n)).toHaveLength(1); expect(look[w.rail]).toBeGreaterThan(0); expect(() => dressed(i, look)).not.toThrow();
      expect(offered(i, w.rail), w.name).not.toContain(look[w.rail]); expect(offered(i, w.rail, [w.id])).toContain(look[w.rail]); if (w.of) expect(offered(i, w.rail, [w.of])).toContain(look[w.rail]);
    } });
  });
});
