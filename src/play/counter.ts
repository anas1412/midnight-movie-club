import type { Action } from '../core/bindings';
import { WARES, type Ware, type WareId } from '../characters/pieces';

export const LINES = {
  first: 'Come closer. I don’t bite. Not customers, anyway.',
  again: 'Back so soon. I do have that effect.',
  on: 'Shoulders back. There. It knows who it belongs to.',
  counting: 'Let me count that.',
  sold: 'Sold. It looked lonely without you.',
  yours: 'Already yours. I never forget a customer.',
  short: 'Short on coins? Go and watch a film. I’ll be here. I’m always here.',
  stranger: 'No credit for strangers. Sign in at the front door first.',
  unfit: 'That one is cut for a lady, darling. I don’t argue with seams.',
  stuck: 'The till is stuck. Give it a minute, darling.',
} as const;
export const ABOUT: Record<WareId, string> = {
  ringmaster: 'He tamed lions in it. Nobody ever tamed the jacket.',
  phantom: 'Careful with that sleeve, darling. Its last owner wasn’t.',
  'opening-night': 'Worn once. The applause is still in the lining.',
  'golden-reel': 'Real gold thread. Real enough, anyway.',
  'crimson-top-hat': 'Wear it and somebody will ask where the lions are.',
  'gold-fedora': 'Nobody follows a man in a gold hat. They just stare.',
  'ivory-top-hat': 'Mind the soup.',
  'emerald-fedora': 'Green with envy. Everybody else will be.',
  'ringmaster-tailcoat': 'No whip included. Don’t ask where it went.',
  'opening-night-gown': 'It walks into a room before you do.',
  'golden-reel-jacket': 'Sit near the projector. It does the rest.',
  'gold-gloves': 'Everything you touch, darling.',
  'emerald-gloves': 'They leave no prints. I checked.',
  'gold-heels': 'Quiet on carpet. I value that.',
  'crimson-patent': 'You could see your sins in that polish.',
  'ivory-patent': 'Don’t dance with anyone clumsy.',
  'gold-chain': 'The watch was pawned separately.',
  'black-pearls': 'Every one of them has a story. I know most.',
  'emerald-scarf': 'Silk. I am particular about silk.',
  'black-rose': 'It never wilts. I never ask why.',
};

export interface Customer {
  signedIn(): boolean;
  owns(ware: Ware): boolean;
  fits(ware: Ware): boolean;
  buys(ware: WareId): Promise<'sold' | 'short' | 'no answer'>;
  tries(ware: Ware | null): void;
  keeps(ware: Ware): void;
  says(line: string): void;
  sold(ware: Ware): void;
}
export class Counter {
  open = false;
  on = false;
  busy = false;
  line = '';
  ware: Ware = WARES[0];
  private met = false;
  private visit = 0;

  constructor(private who: Customer) {}

  enter(): void {
    if (this.open) return;
    this.open = true; this.visit++;
    this.say(this.met ? LINES.again : LINES.first);
    this.met = true;
  }

  leave(): void {
    if (!this.open) return;
    this.open = this.busy = false; this.visit++;
    this.takeOff();
  }

  pick(id: WareId): void {
    if (!this.open || this.busy || id === this.ware.id) return;
    this.ware = WARES.find((w) => w.id === id)!;
    this.say(ABOUT[id]);
    if (this.on) { if (this.who.fits(this.ware)) this.who.tries(this.ware); else this.takeOff(); }
  }

  press(id: WareId): void {
    if (!this.open || this.busy) return;
    const another = id !== this.ware.id;
    this.pick(id);
    if (!another || !this.on) this.wear(another ? ABOUT[id] : LINES.on);
  }

  act(action: Action): boolean {
    if (!this.open) return false;
    if (action === 'jump' || action === 'pause') { this.leave(); return true; }
    if (this.busy) return true;
    if (action === 'interact') this.wear();
    else if (action === 'use') void this.pay();
    return true;
  }

  private wear(line: string = LINES.on): void {
    if (this.on) { this.takeOff(); return; }
    if (!this.who.fits(this.ware)) { this.say(LINES.unfit); return; }
    this.on = true;
    if (this.who.owns(this.ware)) { this.who.keeps(this.ware); this.say(LINES.yours); } else { this.who.tries(this.ware); this.say(line); }
  }

  private takeOff(): void {
    this.on = false;
    this.who.tries(null);
  }

  private async pay(): Promise<void> {
    const { ware, visit } = this, fits = this.who.fits(ware);
    if (this.who.owns(ware)) { this.say(LINES.yours); return; }
    if (!this.who.signedIn()) { this.say(LINES.stranger); return; }
    this.busy = true;
    this.say(LINES.counting);
    const answer = await this.who.buys(ware.id);
    if (answer === 'sold' && fits) this.who.keeps(ware);
    if (visit !== this.visit) return;
    this.busy = false;
    if (answer === 'sold') { this.on = fits; this.who.sold(ware); }
    this.say(answer === 'sold' ? LINES.sold : answer === 'short' ? LINES.short : LINES.stuck);
  }

  private say(line: string): void {
    this.line = line;
    this.who.says(line);
  }
}
