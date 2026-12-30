import { opens } from './key.js';

const MINUTE = 60_000, GAP = 4 * MINUTE, DAY = 86_400_000, MOST = 180;

const STAYING = `?2 - seen BETWEEN 0 AND ${GAP}`;
const TODAY = 'CASE WHEN day = ?3 THEN today ELSE 0 END';
const GAINED = `CASE WHEN ${STAYING} THEN MIN(CAST((?2 - seen) / ${MINUTE} AS INTEGER), ${MOST} - (${TODAY})) ELSE 0 END`;
const STAY = `INSERT INTO purses (door, coins, seen, day, today) VALUES (?1, 0, ?2, ?3, 0) ON CONFLICT (door) DO UPDATE SET
  coins = coins + (${GAINED}), today = (${TODAY}) + (${GAINED}), day = ?3, seen = CASE WHEN ${STAYING} THEN seen + (${GAINED}) * ${MINUTE} ELSE ?2 END
  RETURNING coins`;

const isPublic = (env, room) => env.BROKER.get(env.BROKER.idFromName('broker')).isPublic(room);

async function look(env, { who }) {
  const { results } = await env.COINS.prepare('SELECT coins FROM purses WHERE door = ?').bind(who).all();
  return { coins: results[0]?.coins ?? 0 };
}

async function stay(env, { who, room }) {
  if (!(await isPublic(env, room))) return look(env, { who });
  const now = Date.now(), { results } = await env.COINS.prepare(STAY).bind(who, now, Math.floor(now / DAY)).all();
  return { coins: results[0].coins };
}

export default {
  async fetch(request, env) {
    if (!(await opens(env.COINS_SECRET, request))) return new Response('Wrong key', { status: 401 });
    const work = { '/look': look, '/stay': stay }[new URL(request.url).pathname];
    if (!work || request.method !== 'POST') return new Response('Not found', { status: 404 });
    return Response.json(await work(env, await request.json()));
  },
};
