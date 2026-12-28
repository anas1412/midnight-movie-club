export const BUDGET = 10;
const FINEST = 2;

export const affordable = (pixels: number, ms: number): number => (pixels * BUDGET) / Math.max(ms, 0.1);

export function sharpness(width: number, height: number, screenRatio: number, afford: number): number {
  const most = Math.max(1, Math.min(FINEST, screenRatio || 1));
  return Math.max(1, Math.min(most, Math.sqrt(afford / Math.max(1, width * height))));
}

export const middle = (times: number[]): number => [...times].sort((a, b) => a - b)[times.length >> 1];
