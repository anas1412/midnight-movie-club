export const WHEEL = { x: 2.5, z: -9, w: 2.5, d: 1.15, top: 0.9, bowl: { x: 0.73, r: 0.41 }, ring: 0.3 };
export const CLOTH = { x: -0.425, w: 1.45, d: 0.93, zero: 0.18, zeroWide: 0.09, column: 0.092, row: 0.135, rows: -0.2, outside: 0.1, purse: -0.44 };
export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26] as const;
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const isRed = (n: number): boolean => REDS.has(n);
export const paintOf = (n: number): string => (n === 0 ? '#1f7a4a' : isRed(n) ? '#8f1a1e' : '#17120f');

export function cellOf(n: number): { x: number; z: number; w: number; d: number } {
  const { zero, zeroWide, column, row, rows } = CLOTH;
  if (n === 0) return { x: zero + zeroWide / 2, z: rows + row * 1.5, w: zeroWide, d: row * 3 };
  return { x: zero - column * (Math.floor((n - 1) / 3) + 0.5), z: rows + row * (((n - 1) % 3) + 0.5), w: column, d: row };
}
