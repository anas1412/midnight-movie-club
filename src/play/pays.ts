export interface Backed { look: number }
export const isBacked = (v: unknown): v is Backed => { const { look } = v as Backed; return Number.isInteger(look) && look >= 0 && look <= 1e9; };
export const amount = (n: number): string => `${n.toLocaleString('en')} coin${n === 1 ? '' : 's'}`;
