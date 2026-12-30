import { Folio, SERIF, SOFT, type Laid } from './folio';
import { GUESTS, layOut, TABS, WIDE, type Deed, type Place, type Spot, type Stock } from './outfitter-pages';

export interface OutfitterActions {
  guest(i: number): void;
  wear(rail: number, n: number): void;
  look(rail: number): void;
  done(): void;
  back(): void;
  rustle(): void;
  key(what: 'done' | 'back'): string;
}

export function pickedHue(spots: readonly Spot[], at: string): string {
  const hues = spots.filter((s) => s.deed.do === 'hue');
  return (hues.find((s) => s.id === at) ?? hues.find((s) => s.on))?.text ?? 'Pick a colour';
}

export class Outfitter extends Folio<Stock> {
  constructor(private on: OutfitterActions) { super(); }

  protected lay(stock: Stock, place: Place, width: (text: string) => number): Laid { return layOut(stock, place, width); }
  protected key({ do: what }: Deed): string { return what === 'done' || what === 'back' ? this.on.key(what) : ''; }
  protected rustle(): void { this.on.rustle(); }

  protected heading(g: CanvasRenderingContext2D, page: 0 | 1): void {
    g.textAlign = 'left';
    if (page) { if (this.place.tab !== GUESTS) { g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`; g.fillText(pickedHue(this.spots, this.at), 70, 74); } return; }
    g.fillStyle = '#5e1a15'; g.font = `700 60px ${SERIF}`;
    g.fillText(TABS[this.place.tab], 66, 108);
    g.textAlign = 'right'; g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`;
    g.fillText(this.note, WIDE - 66, 104);
  }

  protected does(deed: Deed): void {
    if (deed.do === 'wear') this.on.wear(deed.rail, deed.n);
    else if (deed.do === 'guest') this.on.guest(deed.i);
    else if (deed.do === 'done') this.on.done();
    else if (deed.do === 'back') this.on.back();
    else if (deed.do === 'tab') this.on.look(deed.tab === GUESTS ? 0 : deed.tab);
  }
}
