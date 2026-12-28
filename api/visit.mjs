import { createHmac } from 'node:crypto';

const EVENTS = new Set(['join', 'leave']);

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).end(); return; }
  let from = '';
  try { from = new URL(req.headers.origin ?? '').host; } catch {}
  if (!from || from !== req.headers.host) { res.status(403).end(); return; }

  const salt = process.env.VISITOR_SALT;
  if (!salt) { res.status(503).end(); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const event = body?.event, room = body?.room;
  if (!EVENTS.has(event) || typeof room !== 'string' || !/^[A-Z2-9]{6}$/.test(room)) { res.status(400).end(); return; }

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const agent = String(req.headers['user-agent'] ?? '');
  const visitor = createHmac('sha256', salt).update(`${ip}|${agent}`).digest('hex').slice(0, 16);
  console.log(JSON.stringify({ mmc: 'visit', event, visitor, room, host: body.host === true }));
  res.status(204).end();
}
