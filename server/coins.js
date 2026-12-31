import { opens } from './key.js';
import { HELD, today } from './holds.js';
import { MOST_EARNED } from './limits.js';
import { PRICES } from './pieces.js';
import { isGame } from './games/index.js';
import { drawn } from './wages.js';
import { Tables } from './tables.js';

export { Tables };

const MINUTE = 60_000, LONGEST = 4, GAP = LONGEST * MINUTE, DAY = 86_400_000;

const STAYING = `?2 - seen BETWEEN 0 AND ${GAP}`;
const TODAY = 'CASE WHEN day = ?3 THEN today ELSE 0 END';
const MINUTES = `CAST((?2 - seen) / ${MINUTE} AS INTEGER)`;
const PAID = `CASE ${MINUTES} ${Array.from({ length: LONGEST }, (_, i) => `WHEN ${i + 1} THEN ?${i + 4}`).join(' ')} ELSE 0 END`;
const GAINED = `CASE WHEN ${STAYING} THEN MIN(${PAID}, ${MOST_EARNED} - (${TODAY})) ELSE 0 END`;
const STAY = `INSERT INTO purses (door, coins, seen, day, today) VALUES (?1, 0, ?2, ?3, 0) ON CONFLICT (door) DO UPDATE SET
  coins = coins + (${GAINED}), today = (${TODAY}) + (${GAINED}), day = ?3, seen = CASE WHEN ${STAYING} THEN seen + ${MINUTES} * ${MINUTE} ELSE ?2 END`;
const HOLDS = `SELECT ${HELD} AS coins, (SELECT GROUP_CONCAT(piece) FROM bought WHERE door = ?1) AS owned, (SELECT today FROM purses WHERE door = ?1 AND day = ?2) AS today`;
const BUY = `INSERT INTO bought (door, piece, paid, at) SELECT ?1, ?2, ?3, ?4 WHERE ${HELD} >= ?3 ON CONFLICT DO NOTHING`;

const isPublic = (env, room) => env.BROKER.get(env.BROKER.idFromName('broker')).isPublic(room);

async function look(env, { who }) {
  const { results: [{ coins, owned, today: earned }] } = await env.COINS.prepare(HOLDS).bind(who, today()).all();
  return { coins, owned: owned?.split(',') ?? [], ...(earned >= MOST_EARNED && { full: true }) };
}

async function stay(env, { who, room }) {
  const now = Date.now();
  if (await isPublic(env, room)) await env.COINS.prepare(STAY).bind(who, now, Math.floor(now / DAY), ...drawn(LONGEST)).run();
  return look(env, { who });
}

async function buy(env, { who, piece }) {
  if (Object.hasOwn(PRICES, piece)) await env.COINS.prepare(BUY).bind(who, piece, PRICES[piece], Date.now()).run();
  return look(env, { who });
}

async function table(env, { who, room, game, what, at, spot }) {
  if (!isGame(game)) return {};
  const name = `${room || `alone:${who}`}:${game}`;
  return env.TABLES.get(env.TABLES.idFromName(name)).play({ who, game, name, what, at, spot });
}

const OLD = 'DELETE FROM pairs WHERE day < ?1';
const CHIPS = ['tallies', 'wagers'].map((t) => `DELETE FROM ${t} WHERE door >= 'chips:' AND door < 'chips;'`);

export default {
  async fetch(request, env) {
    if (!(await opens(env.COINS_SECRET, request))) return new Response('Wrong key', { status: 401 });
    const work = { '/look': look, '/stay': stay, '/buy': buy, '/table': table }[new URL(request.url).pathname];
    if (!work || request.method !== 'POST') return new Response('Not found', { status: 404 });
    return Response.json(await work(env, await request.json()));
  },
  async scheduled(_, env) { await env.COINS.batch([env.COINS.prepare(OLD).bind(today() - 1), ...CHIPS.map((sql) => env.COINS.prepare(sql).bind())]); },
};
