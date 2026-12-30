import { opens } from './key.js';
import { PRICES } from './pieces.js';

const MINUTE = 60_000, GAP = 4 * MINUTE, DAY = 86_400_000, MOST = 180;

const STAYING = `?2 - seen BETWEEN 0 AND ${GAP}`;
const TODAY = 'CASE WHEN day = ?3 THEN today ELSE 0 END';
const GAINED = `CASE WHEN ${STAYING} THEN MIN(CAST((?2 - seen) / ${MINUTE} AS INTEGER), ${MOST} - (${TODAY})) ELSE 0 END`;
const STAY = `INSERT INTO purses (door, coins, seen, day, today) VALUES (?1, 0, ?2, ?3, 0) ON CONFLICT (door) DO UPDATE SET
  coins = coins + (${GAINED}), today = (${TODAY}) + (${GAINED}), day = ?3, seen = CASE WHEN ${STAYING} THEN seen + (${GAINED}) * ${MINUTE} ELSE ?2 END`;
const SPENT = 'COALESCE((SELECT SUM(paid) FROM bought WHERE door = ?1), 0)';
const HOLDS = `SELECT COALESCE((SELECT coins FROM purses WHERE door = ?1), 0) - ${SPENT} AS coins, (SELECT GROUP_CONCAT(piece) FROM bought WHERE door = ?1) AS owned`;
const BUY = `INSERT INTO bought (door, piece, paid, at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT coins FROM purses WHERE door = ?1) - ${SPENT} >= ?3 ON CONFLICT DO NOTHING`;

const isPublic = (env, room) => env.BROKER.get(env.BROKER.idFromName('broker')).isPublic(room);

async function look(env, { who }) {
  const { results: [{ coins, owned }] } = await env.COINS.prepare(HOLDS).bind(who).all();
  return { coins, owned: owned?.split(',') ?? [] };
}

async function stay(env, { who, room }) {
  const now = Date.now();
  if (await isPublic(env, room)) await env.COINS.prepare(STAY).bind(who, now, Math.floor(now / DAY)).run();
  return look(env, { who });
}

async function buy(env, { who, piece }) {
  if (Object.hasOwn(PRICES, piece)) await env.COINS.prepare(BUY).bind(who, piece, PRICES[piece], Date.now()).run();
  return look(env, { who });
}

export default {
  async fetch(request, env) {
    if (!(await opens(env.COINS_SECRET, request))) return new Response('Wrong key', { status: 401 });
    const work = { '/look': look, '/stay': stay, '/buy': buy }[new URL(request.url).pathname];
    if (!work || request.method !== 'POST') return new Response('Not found', { status: 404 });
    return Response.json(await work(env, await request.json()));
  },
};
