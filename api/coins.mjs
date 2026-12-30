import { paced } from './_paced.mjs';
import { whoIs } from './_user.mjs';

const notTooFast = paced(60);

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
  if (!notTooFast(req, res)) return;
  const user = whoIs(req);
  if (!user) return no(401, 'not signed in');

  const staying = req.method === 'POST', { who, room } = (staying && bodyOf(req)) || {};
  if (staying) {
    if (!fromHere(req)) return no(403, 'not from this site');
    if (typeof room !== 'string' || !/^[A-Z2-9]{6}$/.test(room)) return no(400, 'not a room');
    if (who !== user.id) return no(409, 'somebody else has signed in');
  }
  try {
    const answer = await fetch(new URL(staying ? '/stay' : '/look', server), { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ who: user.id, ...(staying && { room }) }), signal: AbortSignal.timeout(5000) });
    if (!answer.ok) throw new Error(`the coins answered ${answer.status}`);
    res.status(200).json({ ...(await answer.json()), who: user.id });
  } catch (e) {
    console.error(JSON.stringify({ mmc: 'coins', why: e.message }));
    no(502, 'the coins do not answer');
  }
}
