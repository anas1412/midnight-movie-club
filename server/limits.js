export const MOST_EARNED = 200;
export const MOST_FROM_ONE = 100;
const HOUR = 3_600_000, AHEAD_OF_UTC = 1;
export const dayOf = (at) => Math.floor((at + AHEAD_OF_UTC * HOUR) / (24 * HOUR));
