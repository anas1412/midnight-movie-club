import { paced } from './_paced.mjs';
import { whoIs } from './_user.mjs';
import { PRICES } from '../server/pieces.js';

const notTooFast = paced(60), notTooFastAtTheTables = paced(240);
const PLAYS = { blackjack: ['look', 'join', 'grown', 'leave', 'deal', 'hit', 'stand', 'double', 'more', 'less'], roulette: ['look', 'join', 'grown', 'leave', 'put', 'take', 'ready', 'again'] };
const inRoom = (room) => typeof room === 'string' && /^[A-Z2-9]{6}$/.test(room), upTo = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;
const plays = ({ game, what, at, spot, room }) => typeof game === 'string' && Object.hasOwn(PLAYS, game) && PLAYS[game].includes(what) && upTo(at, 63) && upTo(spot, 156) && (room === '' || inRoom(room));

const bodyOf = ({ body }) => {
  if (typeof body !== 'string') return body;
  try { return JSON.parse(body); } catch { return null; }
};
const fromHere = ({ headers }) => {
  try { return new URL(headers.origin ?? '').host === headers.host; } catch { return false; }
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const no = (code, error) => { res.status(code).json({ error }); };
  if (req.method !== 'GET' && req.method !== 'POST') return no(405, 'GET or POST');
  const server = process.env.COINS_SERVER?.trim(), secret = process.env.COINS_SECRET?.trim();
  if (!server || !secret) return no(503, 'coins not configured');
  const asking = req.method === 'POST', body = (asking && bodyOf(req)) || {}, { who, room, piece, game } = body, buying = piece !== undefined, playing = game !== undefined && !buying;
  if (!(playing ? notTooFastAtTheTables : notTooFast)(req, res)) return;
  const user = whoIs(req) ?? (playing && body.what === 'look' && who === '' && room ? { id: '' } : null);
  if (!user) return no(401, 'not signed in');

  if (asking) {
    if (!fromHere(req)) return no(403, 'not from this site');
    if (playing) { if (!plays(body)) return no(400, 'not a play'); }
    else if (buying ? typeof piece !== 'string' || !Object.hasOwn(PRICES, piece) : !inRoom(room)) return no(400, buying ? 'not for sale' : 'not a room');
    if (who !== user.id) return no(409, 'somebody else has signed in');
  }
  try {
    const answer = await fetch(new URL(playing ? '/table' : buying ? '/buy' : asking ? '/stay' : '/look', server), { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ who: user.id, ...(asking && (playing ? { game, room, what: body.what, at: body.at, spot: body.spot } : buying ? { piece } : { room })) }), signal: AbortSignal.timeout(5000) });
    if (!answer.ok) throw new Error(`the coins answered ${answer.status}`);
    res.status(200).json({ ...(await answer.json()), who: user.id });
  } catch (e) {
    console.error(JSON.stringify({ mmc: 'coins', why: e.message }));
    no(502, 'the coins do not answer');
  }
}
