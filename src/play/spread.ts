export interface Dish { what: 'glass' | 'snack'; which: number; left: number }
export interface Thing extends Dish { id: number }
export interface Spread {
  things: (Thing | null)[];
  by: number;
  did: 'laid' | 'took' | 'refused' | null;
  id: number;
  last: number;
}

export const PLACES = 8;
export const emptySpread = (): Spread => ({ things: Array.from({ length: PLACES }, () => null), by: -1, did: null, id: 0, last: 0 });
export const lying = (s: Spread): Thing[] => s.things.filter((t) => t !== null);

export class Waiter {
  spread = emptySpread();

  adopt(s: Spread): void { this.spread = structuredClone(s); }

  lay(by: number, { what, which, left }: Dish): boolean {
    const free = this.spread.things.indexOf(null);
    if (free < 0) return this.say(by, 'refused', 0);
    const id = ++this.spread.last;
    this.spread.things[free] = { id, what, which, left };
    return this.say(by, 'laid', id);
  }

  lift(by: number, id: number): boolean {
    const at = this.spread.things.findIndex((t) => t?.id === id);
    if (at < 0) return this.say(by, 'refused', id);
    this.spread.things[at] = null;
    return this.say(by, 'took', id);
  }

  private say(by: number, did: 'laid' | 'took' | 'refused', id: number): boolean {
    Object.assign(this.spread, { by, did, id });
    return did !== 'refused';
  }
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
export const isId = (v: unknown): v is number => whole(v, 1e9);
export function isDish(v: unknown): v is Dish {
  const d = v as Record<string, unknown> | null;
  return typeof d === 'object' && d !== null && (d.what === 'glass' || d.what === 'snack') && whole(d.which, 99) && typeof d.left === 'number' && d.left >= 0 && d.left <= 1;
}
export function isSpread(v: unknown): v is Spread {
  const s = v as Record<string, unknown> | null;
  if (typeof s !== 'object' || s === null || !Array.isArray(s.things) || s.things.length !== PLACES) return false;
  const there = s.things.filter((t) => t !== null);
  return there.every((t) => isDish(t) && isId((t as Thing).id)) && new Set(there.map((t) => t.id)).size === there.length
    && whole((s.by as number) + 1, 64) && (s.did === null || s.did === 'laid' || s.did === 'took' || s.did === 'refused') && isId(s.id) && isId(s.last) && there.every((t) => t.id <= (s.last as number));
}
