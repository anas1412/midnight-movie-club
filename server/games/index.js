import { rules as blackjack } from './blackjack.js';
import { rules as darts } from './darts.js';
import { rules as roulette } from './roulette.js';

const GAMES = { blackjack, darts, roulette };
export const isGame = (game) => typeof game === 'string' && Object.hasOwn(GAMES, game);
export const rulesOf = (game) => GAMES[game];
