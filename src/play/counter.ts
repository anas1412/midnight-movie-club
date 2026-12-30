import type { Action } from '../core/bindings';
import { PIECES, type Piece, type PieceId } from '../characters/pieces';

export const LINES = {
  first: 'You found the door. Clever. Now find your purse.',
  again: 'Back so soon. I do have that effect.',
  on: 'Shoulders back. There. It knows who it belongs to.',
  counting: 'Let me count that.',
  sold: 'Sold. It looked lonely without you.',
  yours: 'Already yours. I never forget a customer.',
  short: 'Short on coins? Go and watch a film. I’ll be here. I’m always here.',
  stranger: 'No credit for strangers. Sign in at the front door first.',
  stuck: 'The till is stuck. Give it a minute, darling.',
} as const;
export const ABOUT: Record<PieceId, string> = {
  ringmaster: 'He tamed lions in it. Nobody ever tamed the jacket.',
  phantom: 'Careful with that sleeve, darling. Its last owner wasn’t.',
  'opening-night': 'Worn once. The applause is still in the lining.',
  'golden-reel': 'Real gold thread. Real enough, anyway.',
};

export interface Customer {
  signedIn(): boolean;
  owns(piece: PieceId): boolean;
  buys(piece: PieceId): Promise<'sold' | 'short' | 'no answer'>;
  tries(piece: Piece | null): void;
  keeps(piece: Piece): void;
  says(line: string): void;
  sold(piece: Piece): void;
}
export interface Ticket { piece: Piece; paid: boolean; line: string; keys: readonly (readonly [Action, string])[] }

export class Counter {
  open = false;
  on = false;
  private at = 0;
  private busy = false;
  private line = '';
  private met = false;
  private visit = 0;

  constructor(private who: Customer) {}

  get piece(): Piece { return PIECES[this.at]; }

  enter(): void {
    if (this.open) return;
    this.open = true; this.on = false; this.visit++;
    this.say(this.met ? LINES.again : LINES.first);
    this.met = true;
  }

  leave(): void {
    if (!this.open) return;
    this.open = this.busy = false; this.visit++;
    this.takeOff();
  }

  get ticket(): Ticket {
    const { piece } = this, paid = this.who.owns(piece.id);
    return { piece, paid, line: this.line, keys: [['right', 'See another'], ['interact', this.on ? 'Take it off' : paid ? 'Put it on' : 'Try it on'], ...(paid ? [] : [['use', 'Pay for it'] as const]), ['drop', 'Leave']] };
  }

  act(action: Action): boolean {
    if (!this.open) return false;
    if (action === 'drop' || action === 'pause') { this.leave(); return true; }
    if (this.busy) return true;
    if (action === 'left' || action === 'right') {
      this.at = (this.at + (action === 'right' ? 1 : -1) + PIECES.length) % PIECES.length;
      this.say(ABOUT[this.piece.id]);
      if (this.on) this.who.tries(this.piece);
    } else if (action === 'interact') this.wear();
    else if (action === 'use') void this.pay();
    return true;
  }

  private wear(): void {
    if (this.on) { this.takeOff(); return; }
    this.on = true;
    if (this.who.owns(this.piece.id)) { this.who.keeps(this.piece); this.say(LINES.yours); } else { this.who.tries(this.piece); this.say(LINES.on); }
  }

  private takeOff(): void {
    this.on = false;
    this.who.tries(null);
  }

  private async pay(): Promise<void> {
    const { piece, visit } = this;
    if (this.who.owns(piece.id)) { this.say(LINES.yours); return; }
    if (!this.who.signedIn()) { this.say(LINES.stranger); return; }
    this.busy = true;
    this.say(LINES.counting);
    const answer = await this.who.buys(piece.id);
    if (answer === 'sold') this.who.keeps(piece);
    if (visit !== this.visit) return;
    this.busy = false;
    if (answer === 'sold') { this.on = true; this.who.sold(piece); }
    this.say(answer === 'sold' ? LINES.sold : answer === 'short' ? LINES.short : LINES.stuck);
  }

  private say(line: string): void {
    this.line = line;
    this.who.says(line);
  }
}
