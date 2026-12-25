/**
 * How finely the house is drawn: at the screen's own pixels where the graphics card keeps up, coarser
 * where it does not. A browser counts in pixels of its own, larger than the screen's when Windows shows
 * things at 125% or the screen is a fine one; drawn at those, the picture is stretched and soft.
 *
 * It is found out once, behind the loading screen, and after that changes only with the window: a new
 * size rebuilds every buffer, which during play would show as a stutter.
 */

/** What the card may spend on one picture, in ms. 60 a second leave 16.7; the rest is for a shared film, made or played on the same card. */
export const BUDGET = 10;
/** Finer than this nobody sees, on the very fine screens of phones. */
const FINEST = 2;

/** Pixels the card can draw within the budget, having drawn `pixels` in `ms`. */
export const affordable = (pixels: number, ms: number): number => (pixels * BUDGET) / Math.max(ms, 0.1);

/** Pixels drawn for each of the browser's own, across: as many as the screen has where `afford` allows, and never fewer than one. */
export function sharpness(width: number, height: number, screenRatio: number, afford: number): number {
  const most = Math.max(1, Math.min(FINEST, screenRatio || 1));
  return Math.max(1, Math.min(most, Math.sqrt(afford / Math.max(1, width * height))));
}

/** The middle one of `times`, which one slow picture among them does not move. */
export const middle = (times: number[]): number => [...times].sort((a, b) => a - b)[times.length >> 1];
