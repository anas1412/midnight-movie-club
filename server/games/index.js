import { rules as blackjack } from './blackjack.js';
import { rules as chess } from './chess.js';
import { rules as darts } from './darts.js';
import { rules as roulette } from './roulette.js';
import { rules as slots } from './slots.js';

const GAMES = { blackjack, chess, darts, roulette, slots };
export const isGame = (game) => typeof game === 'string' && Object.hasOwn(GAMES, game);
export const rulesOf = (game) => GAMES[game];
