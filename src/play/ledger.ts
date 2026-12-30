import { wareCard } from '../characters/catalogue';
import { WARES, WHOLE, type WareId } from '../characters/pieces';
import { coin, Folio, INK, RED, SERIF, SOFT, stamp, type Laid } from './folio';
import { layLedger, paidFor, PLATE, SHELVES, type Shelf } from './ledger-pages';
import { EVERYTHING, HIGH, WIDE, type Deed, type Place } from './outfitter-pages';
import { pickedHue } from './outfitter';
import type { Way } from './nearest';

export interface LedgerActions {
  picks(id: WareId): void;
  presses(id: WareId): void;
  tries(): void;
  pays(): void;
  leaves(): void;
  rustle(): void;
  key(what: 'try' | 'pay' | 'back'): string;
}

export function wrapped(text: string, most: number, width: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) { const last = lines[lines.length - 1]; if (last && width(`${last} ${word}`) <= most) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
  return lines;
}

export class Ledger extends Folio<Shelf> {
  constructor(private on: LedgerActions) { super(0x123230); }

  protected lay(shelf: Shelf, place: Place, width: (text: string) => number): Laid { return layLedger(shelf, place, width); }
  protected key({ do: what }: Deed): string { return what === 'try' || what === 'pay' || what === 'back' ? this.on.key(what) : ''; }
  protected rustle(): void { this.on.rustle(); }
  protected override written(page: number): unknown { const s = this.stock!; return page === 1 ? [s.picked, s.line, s.owned.length, this.print(this.picture()) !== null] : page ? '' : s.coins; }
  private picture(): string { return wareCard(WARES.find((w) => w.id === this.stock!.picked)!).picture; }

  protected heading(g: CanvasRenderingContext2D, page: 0 | 1): void {
    const { coins, picked, line, owned } = this.stock!;
    g.textAlign = 'left';
    if (!page) {
      g.fillStyle = '#5e1a15'; g.font = `700 60px ${SERIF}`; g.fillText(this.place.tab === EVERYTHING ? 'Her ledger' : SHELVES[this.place.tab], 66, 108);
      if (coins === null) return;
      const has = coins.toLocaleString('en');
      g.textAlign = 'right'; g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`;
      coin(g, WIDE - 66 - g.measureText(`You have ${has}`).width - 28, 94, 16);
      g.fillStyle = SOFT; g.fillText(`You have ${has}`, WIDE - 66, 104);
      return;
    }
    g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`; g.fillText(pickedHue(this.spots, this.at), 70, 74);
    const ware = WARES.find((w) => w.id === picked)!, card = wareCard(ware), img = this.print(card.picture), { x, y, size } = PLATE, left = x + size + 36, room = WIDE - 60 - left, paid = paidFor(ware, owned);
    const width = (text: string): number => g.measureText(text).width;
    g.save(); g.shadowColor = 'rgba(40,20,5,.45)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = '#efe4c8'; g.fillRect(x, y + 14, size, size); g.restore();
    g.fillStyle = '#c4b08a'; g.fillRect(x + 11, y + 25, size - 22, size - 22);
    if (img) g.drawImage(img, x + 11, y + 25, size - 22, size - 22);
    g.fillStyle = INK; g.font = `700 50px ${SERIF}`;
    let at = y + 62;
    for (const l of wrapped(ware.name, room, width)) { g.fillText(l, left, at, room); at += 54; }
    g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`; g.fillText(card.kind, left, at, room); at += 84;
    if (paid) stamp(g, left + 130, at - 8, 0.8);
    else { coin(g, left + 26, at - 20, 26); g.fillStyle = RED; g.font = `700 62px ${SERIF}`; g.fillText(ware.price.toLocaleString('en'), left + 66, at); }
    const set = ware.rail !== WHOLE && ware.of ? WARES.find((w) => w.id === ware.of)! : null;
    if (set && !paid) { at += 56; g.fillStyle = SOFT; g.font = `italic 28px ${SERIF}`; for (const l of wrapped(`Or the whole ${set.name} for ${set.price.toLocaleString('en')}`, room, width)) { g.fillText(l, left, at, room); at += 34; } }
    g.strokeStyle = '#9c8258'; g.lineWidth = 2; g.beginPath(); g.moveTo(66, 632); g.lineTo(WIDE - 66, 632); g.stroke();
    g.fillStyle = RED; g.font = `italic 50px ${SERIF}`;
    wrapped(`\u201c${line}\u201d`, WIDE - 150, width).forEach((l, i) => g.fillText(l, 75, 710 + i * 62));
    g.fillStyle = SOFT; g.font = `italic 30px ${SERIF}`; g.textAlign = 'right'; g.fillText('No credit. No returns. No haggling.', WIDE - 66, HIGH - 270);
  }

  protected does(deed: Deed): void {
    if (deed.do === 'ware') this.on.presses(deed.id);
    else if (deed.do === 'try') this.on.tries();
    else if (deed.do === 'pay') this.on.pays();
    else if (deed.do === 'back') this.on.leaves();
  }

  override move(way: Way): void {
    super.move(way);
    const deed = this.spots.find((s) => s.id === this.at)?.deed;
    if (deed?.do === 'ware') this.on.picks(deed.id);
  }
}
