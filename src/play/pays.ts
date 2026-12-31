export interface Backed { look: number }
export const isBacked = (v: unknown): v is Backed => { const { look } = v as Backed; return Number.isInteger(look) && look >= 0 && look <= 1e9; };
export const STAKES = [1, 5, 10, 20, 50] as const;
export class Swing {
  private falls = false;
  down(more: boolean, less: boolean): boolean { if (!more) this.falls = true; else if (!less) this.falls = false; return this.falls; }
}
export const amount = (n: number): string => `${n.toLocaleString('en')} coin${n === 1 ? '' : 's'}`;
export const toBet = (n: number, held: number | null): string => (held !== null && held > n ? `You can bet ${n.toLocaleString('en')} more today` : `You have ${amount(n)} to bet`);
