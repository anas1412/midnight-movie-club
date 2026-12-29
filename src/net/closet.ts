import { fromLabels, labelsOf, lookOf } from '../characters/wardrobe';
import type { Settings } from '../core/settings';
import type { User } from './account';
import { cleanName } from './protocol';

export type Shelf = Pick<Settings, 'looks' | 'guest' | 'owner' | 'unsent' | 'nick' | 'nickUnsent'>;
interface Kept { who: string; guest: string; looks: Record<string, unknown>; name?: string }

async function ask(body?: Kept): Promise<Partial<Kept>> {
  const answer = await fetch('/api/wardrobe', { ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(8000) });
  if (!answer.ok) throw new Error(`the wardrobe answered ${answer.status}`);
  return answer.json() as Promise<Partial<Kept>>;
}

export class Closet {
  private who = '';
  private guest = '';
  private line = Promise.resolve();

  constructor(private shelf: Shelf, private save: () => void, private changed: (guest: string) => void) {}

  opens(user: User | null): Promise<void> {
    const who = user?.id ?? '', { shelf } = this;
    if (who === this.who) return this.line;
    this.who = who; this.guest = '';
    if (who && shelf.owner && shelf.owner !== who) {
      Object.assign(shelf, { looks: {}, unsent: [], nick: '', nickUnsent: false, owner: who });
      this.save();
      this.changed('');
    }
    return this.next(() => this.fetchFor(who));
  }

  keep(name: string, look: readonly number[]): Promise<void> {
    const { shelf } = this;
    shelf.looks = { ...shelf.looks, [name]: [...look] };
    shelf.unsent = [...shelf.unsent.filter((n) => n !== name), name];
    this.save();
    return this.next(() => this.send());
  }

  callsMe(nick: string): Promise<void> {
    this.shelf.nick = nick;
    this.shelf.nickUnsent = true;
    this.save();
    return this.next(() => this.send());
  }

  goesAs(guest: string): Promise<void> {
    return this.next(async () => {
      if (guest === this.guest) return;
      await ask({ who: this.who, guest, looks: {} });
      this.guest = guest;
    });
  }

  private next(work: () => Promise<void>): Promise<void> {
    const { who } = this;
    return (this.line = this.line.then(async () => {
      if (!who || who !== this.who) return;
      try { await work(); } catch (e) { console.warn('The wardrobe stays in this browser for now', e); }
    }));
  }

  private async fetchFor(who: string): Promise<void> {
    const { guest = '', looks = {}, name = '', who: whose } = await ask(), { shelf } = this;
    if (whose !== who || who !== this.who) return;
    const names = Object.keys(looks);
    if (names.length) shelf.looks = { ...Object.fromEntries(names.map((n) => [n, [...fromLabels(looks[n])]])), ...Object.fromEntries(shelf.unsent.map((n) => [n, shelf.looks[n]])) };
    else shelf.unsent = Object.keys(shelf.looks);
    if (!shelf.nickUnsent) shelf.nick = cleanName(name);
    shelf.owner = who;
    this.guest = guest;
    this.save();
    this.changed(guest);
    await this.send();
  }

  private async send(): Promise<void> {
    const { shelf, who } = this, sent = shelf.unsent.map((n) => [n, shelf.looks[n]] as const), name = shelf.nickUnsent ? shelf.nick : undefined;
    if (!sent.length && name === undefined) return;
    await ask({ who, guest: '', looks: Object.fromEntries(sent.map(([n, look]) => [n, labelsOf(lookOf(look))])), name });
    if (who !== this.who) return;
    shelf.unsent = shelf.unsent.filter((n) => !sent.some(([m, look]) => m === n && look === shelf.looks[n]));
    if (name === shelf.nick) shelf.nickUnsent = false;
    this.save();
  }
}
