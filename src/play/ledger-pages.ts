import { HUES, wareCard, type Hue } from '../characters/catalogue';
import { WARES, WHOLE, type Ware, type WareId } from '../characters/pieces';
import { CELL, COLUMNS, EVERYTHING, HIGH, PER_PAGE, SIDE, STEP, TABBED, TOP, WIDE, type Deed, type Place, type Spot } from './outfitter-pages';

export const SHELVES = ['Everything', 'Outfits', 'Hats', 'Clothes', 'Gloves', 'Shoes', 'Accessories'] as const;
export const SIFTS = { '': 'All', can: 'Within your purse', mine: 'Already yours' } as const;
export interface Shelf { picked: WareId; on: boolean; fits: boolean; busy: boolean; coins: number | null; owned: readonly string[]; line: string }
export const PLATE = { x: SIDE, y: 214, size: 372 };
export const paidFor = ({ id, of }: Ware, owned: readonly string[]): boolean => owned.includes(id) || (of !== null && owned.includes(of));

const onShelf = (tab: number, { rail }: Ware): boolean => tab === EVERYTHING || rail === (tab === 1 ? WHOLE : tab - 2);
const sifted = ({ coins, owned }: Shelf, how: string, w: Ware): boolean => !how || (how === 'mine' ? paidFor(w, owned) : !paidFor(w, owned) && coins !== null && w.price <= coins);
export const found = (s: Shelf, { tab, kind, hue }: Pick<Place, 'tab' | 'kind' | 'hue'>): Ware[] => WARES.filter((w) => onShelf(tab, w) && sifted(s, kind, w) && (!hue || wareCard(w).hue === hue));

export function layLedger(s: Shelf, at: Place, width: (text: string) => number): { spots: Spot[]; spread: number; of: number } {
  const spots: Spot[] = [];
  const put = (page: 0 | 1 | 2, x: number, y: number, w: number, h: number, deed: Deed, more: Partial<Spot> = {}): void => {
    const left = page * WIDE + x;
    spots.push({ id: JSON.stringify(deed), page, deed, left, right: left + w, top: y, bottom: y + h, text: '', under: '', picture: '', on: false, off: false, ...more });
  };
  const wares = found(s, at), of = Math.max(1, Math.ceil(wares.length / PER_PAGE)), spread = Math.max(0, Math.min(at.spread, of - 1));
  wares.slice(spread * PER_PAGE, (spread + 1) * PER_PAGE).forEach((w, k) => {
    const paid = paidFor(w, s.owned);
    put(0, SIDE + (k % COLUMNS) * CELL, TOP + Math.floor(k / COLUMNS) * STEP, CELL, STEP - 12, { do: 'ware', id: w.id }, { text: w.name, under: paid ? '' : w.price.toLocaleString('en'), ...(!paid && { price: w.price }), paid, picture: wareCard(w).picture, on: w.id === s.picked, off: s.busy });
  });
  SHELVES.forEach((text, tab) => put(2, 0, 70 + tab * 168, TABBED, 156, { do: 'tab', tab }, { text, on: tab === at.tab }));
  let x = SIDE;
  for (const [kind, text] of Object.entries(SIFTS)) {
    const wide = width(text);
    put(0, x - 8, 138, wide + 16, 50, { do: 'kind', kind }, { text, on: kind === at.kind, off: kind !== at.kind && !found(s, { ...at, kind }).length });
    x += wide + 44;
  }
  (Object.keys(HUES) as Hue[]).forEach((hue, k) => put(1, SIDE + 4 + k * 96, 96, 84, 84, { do: 'hue', hue }, { text: HUES[hue], on: hue === at.hue, off: hue !== at.hue && !found(s, { ...at, hue }).length }));
  const paid = paidFor(WARES.find((w) => w.id === s.picked)!, s.owned);
  put(1, SIDE - 8, HIGH - 238, 400, 56, { do: 'try' }, { text: s.on ? 'Take it off' : paid ? 'Put it on' : 'Try it on', off: s.busy || !s.fits });
  if (!paid) put(1, WIDE - SIDE - 322, HIGH - 238, 330, 56, { do: 'pay' }, { text: 'Pay for it', off: s.busy });
  put(0, SIDE - 8, HIGH - 92, 330, 56, { do: 'back' }, { text: 'Leave the shop' });
  if (of > 1) {
    put(0, WIDE - 260, HIGH - 92, 200, 56, { do: 'turn', by: -1 }, { text: 'Back a page', off: spread === 0 });
    put(1, 60, HIGH - 92, 200, 56, { do: 'turn', by: 1 }, { text: 'Turn the page', off: spread === of - 1 });
  }
  return { spots, spread, of };
}
