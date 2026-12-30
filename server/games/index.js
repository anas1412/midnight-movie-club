import { rules as blackjack } from './blackjack.js';
import { rules as chess } from './chess.js';
import { rules as roulette } from './roulette.js';

const GAMES = { blackjack, roulette, chess };
export const isGame = (game) => typeof game === 'string' && Object.hasOwn(GAMES, game);
export const rulesOf = (game) => GAMES[game];
