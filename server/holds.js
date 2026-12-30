export const MOST_LOST = 200;
export const SPENT = 'COALESCE((SELECT SUM(paid) FROM bought WHERE door = ?1), 0)';
export const STAKED = 'COALESCE((SELECT SUM(staked) FROM wagers WHERE door = ?1), 0)';
export const HELD = `(COALESCE((SELECT coins FROM purses WHERE door = ?1), 0) + COALESCE((SELECT SUM(net) FROM tallies WHERE door = ?1), 0) - ${SPENT} - ${STAKED})`;
export const LOSABLE = (day) => `(${MOST_LOST} + COALESCE((SELECT net FROM tallies WHERE door = ?1 AND day = ${day}), 0) - ${STAKED})`;
export const CHIPS_A_DAY = 1000, MOST_FROM_ONE = 100;
export const CHIPS = (day) => `(${CHIPS_A_DAY} + COALESCE((SELECT net FROM tallies WHERE door = ?1 AND day = ${day}), 0) - ${STAKED})`;
export const today = () => Math.floor(Date.now() / 86_400_000);
