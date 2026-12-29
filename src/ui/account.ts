import type { Door, Standing } from '../net/account';
import type { PlateText } from '../world/nameplate';

type Spot = Door | 'leave' | 'rename';

const SAYS: Record<Spot, string> = { google: 'Sign in with Google', discord: 'Sign in with Discord', leave: 'Sign out', rename: 'Change name' };
const KINDLE = 9, FADE = 0.45;

export class AccountStrip {
  readonly element = document.createElement('div');
  private doors: Door[] = [];
  private over: Spot | null = null;
  private pressed: Spot | null = null;
  private lit = new Map<Spot | 'hint', number>();
  private at = 0;

  constructor(private act: { enter(door: Door): void; leave(): void; rename(): void }) {
    this.element.className = 'account';
  }

  show({ user, doors }: Standing): void {
    this.doors = doors;
    this.over = this.pressed = null;
    this.lit.clear();
    this.element.replaceChildren(...(user ? [this.spot('rename', () => this.act.rename()), this.spot('leave', () => this.act.leave())] : doors.map((door) => this.spot(door, () => this.act.enter(door)))));
  }

  call(): void {
    for (const what of ['hint', ...this.doors] as const) this.lit.set(what, 1);
  }

  glow(now: number): Pick<PlateText, 'doors' | 'lit' | 'pressed'> {
    const dt = Math.min(0.1, Math.max(0, (now - this.at) / 1000));
    this.at = now;
    const lit: PlateText['lit'] = {};
    for (const what of ['hint', 'leave', 'rename', ...this.doors] as const) {
      const was = this.lit.get(what) ?? 0;
      const next = what === this.over ? was + (1 - was) * (1 - Math.exp(-KINDLE * dt)) : Math.max(0, was - dt * (was > 0.6 ? FADE : FADE * 3));
      this.lit.set(what, next);
      if (next > 0.02) lit[what] = Math.round(next * 24) / 24;
    }
    return { doors: this.doors, lit, pressed: this.pressed };
  }

  private spot(what: Spot, run: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'account-spot'; b.ariaLabel = SAYS[what];
    const over = (on: boolean) => (): void => { if (on) this.over = what; else if (this.over === what) this.over = this.pressed = null; };
    b.addEventListener('pointerenter', over(true)); b.addEventListener('focus', over(true));
    b.addEventListener('pointerleave', over(false)); b.addEventListener('blur', over(false));
    b.addEventListener('pointerdown', () => { this.pressed = what; });
    b.addEventListener('pointerup', () => { this.pressed = null; });
    b.addEventListener('click', () => { b.blur(); run(); });
    return b;
  }
}
