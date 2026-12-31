import { dayOf } from './limits.js';

export const SPENT = 'COALESCE((SELECT SUM(paid) FROM bought WHERE door = ?1), 0)';
export const STAKED = 'COALESCE((SELECT SUM(staked) FROM wagers WHERE door = ?1), 0)';
export const HELD = `(COALESCE((SELECT coins FROM purses WHERE door = ?1), 0) + COALESCE((SELECT SUM(net) FROM tallies WHERE door = ?1), 0) - ${SPENT} - ${STAKED})`;
export const today = () => dayOf(Date.now());
