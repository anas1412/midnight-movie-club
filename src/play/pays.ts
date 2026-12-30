export type Pays = 'house' | 'chips' | 'coins';
export interface Backed { pays: Pays; look: number }

export const TURNS = ['coins', 'stir', 'house', 'chips'] as const;
export type Turn = (typeof TURNS)[number];
export const isTurn = (what: string): what is Turn => (TURNS as readonly string[]).includes(what);
export const turnsAt = (b: Backed, between: boolean, free: boolean): Turn[] => (b.pays === 'house' ? (between ? ['chips'] : []) : ['stir', 'house', ...(free ? ['coins' as const] : [])]);
export const turnedTo = (b: Backed, what: Turn): Backed => (what === 'stir' ? { pays: b.pays, look: b.look + 1 } : { pays: what === 'coins' && b.pays === 'coins' ? 'chips' : what, look: 0 });
export const isBacked = (v: unknown): v is Backed => { const b = v as Backed; return (b.pays === 'house' || b.pays === 'chips' || b.pays === 'coins') && Number.isInteger(b.look) && b.look >= 0 && b.look <= 1e9; };
export const amount = (n: number, pays: Pays): string => `${n} ${pays === 'coins' ? 'coin' : 'chip'}${n === 1 ? '' : 's'}`;
