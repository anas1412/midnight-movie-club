import { paced } from './_paced.mjs';
import { whoIs } from './_user.mjs';

const GUESTS = new Set(['Fox', 'Bear', 'Rabbit', 'Raccoon', 'Cat', 'Rat', 'Crow', 'Owl', 'Dragon', 'Penguin', 'Monkey']);
const RAILS = new Set(['hat', 'clothes', 'gloves', 'shoes', 'accessory']);
const notTooFast = paced(60);

const isThings = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWorn = (v) => isThings(v) && Object.entries(v).every(([rail, name]) => RAILS.has(rail) && typeof name === 'string' && /^[A-Za-z][A-Za-z -]{0,39}$/.test(name));
const isName = (v) => v === undefined || (typeof v === 'string' && v.length <= 28 && !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/u.test(v));
const isKept = ({ guest, looks, name }) => isName(name) && (guest === '' || GUESTS.has(guest)) && isThings(looks) && Object.entries(looks).every(([name, worn]) => GUESTS.has(name) && isWorn(worn));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.status(405).json({ error: 'GET or POST' }); return; }
  const server = process.env.WARDROBE_SERVER?.trim(), secret = process.env.WARDROBE_SECRET?.trim();
  if (!server || !secret) { res.status(503).json({ error: 'wardrobe not configured' }); return; }
  if (!notTooFast(req, res)) return;
  const user = whoIs(req);
  if (!user) { res.status(401).json({ error: 'not signed in' }); return; }

  let work = '/open', told = { who: user.id };
  if (req.method === 'POST') {
    let from = '', body = req.body;
    try { from = new URL(req.headers.origin ?? '').host; } catch {}
    if (!from || from !== req.headers.host) { res.status(403).json({ error: 'not from this site' }); return; }
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
    if (!isThings(body) || !isKept(body)) { res.status(400).json({ error: 'not a wardrobe' }); return; }
    if (body.who !== user.id) { res.status(409).json({ error: 'somebody else has signed in' }); return; }
    work = '/keep'; told = { who: user.id, guest: body.guest, looks: body.looks, name: body.name };
  }
  try {
    const answer = await fetch(new URL(work, server), { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify(told), signal: AbortSignal.timeout(5000) });
    if (!answer.ok) throw new Error(`the wardrobe answered ${answer.status}`);
    res.status(200).json({ ...(await answer.json()), who: user.id });
  } catch (e) {
    console.error(JSON.stringify({ mmc: 'wardrobe', why: e.message }));
    res.status(502).json({ error: 'the wardrobe does not answer' });
  }
}
