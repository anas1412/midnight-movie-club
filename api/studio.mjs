// Lets a browser into a room's LiveKit room, where the shared screen and the voices travel. The
// answer is a pass signed with the project's secret, which lives in this project's environment on
// Vercel and never reaches a browser.
//
// Needs three environment variables, from the LiveKit project's settings: LIVEKIT_URL (wss://...),
// LIVEKIT_API_KEY and LIVEKIT_API_SECRET. Without them it answers 503, and the players' browsers
// link to one another directly instead.

import { createHmac, randomUUID } from 'node:crypto';

/** Seconds in which a pass must be used. Someone already in stays in after that: LiveKit renews theirs itself. */
const TTL = 600;
/** One for each guest of the house, and a few to spare for a browser that comes back before its old self is gone. */
const MOST = 14;

const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** A LiveKit pass for `who` into `room`: hear and see all, send a voice and a shared screen, nothing else. */
export function pass(key, secret, room, who, now = Math.floor(Date.now() / 1000)) {
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({
    iss: key, sub: who, nbf: now - 10, exp: now + TTL,
    video: { roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: false, canPublishSources: ['microphone', 'screen_share', 'screen_share_audio'] },
    roomConfig: { maxParticipants: MOST },
  })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  // Only pages of this site may ask, same rule as api/turn.mjs.
  let from = '';
  try { from = new URL(req.headers.origin ?? '').host; } catch { /* no origin */ }
  if (!from || from !== req.headers.host) { res.status(403).json({ error: 'not from this site' }); return; }

  const url = process.env.LIVEKIT_URL?.trim(), key = process.env.LIVEKIT_API_KEY?.trim(), secret = process.env.LIVEKIT_API_SECRET?.trim();
  if (!url || !key || !secret) { res.status(503).json({ error: 'studio not configured' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  // Not the room code, which is short and gets read aloud, but the long secret the host gives to those it lets in.
  const room = body?.room;
  if (typeof room !== 'string' || !/^[a-z0-9]{32}$/.test(room)) { res.status(400).json({ error: 'no such room' }); return; }
  // The name is made here, so nobody can come in under someone else's.
  const id = randomUUID();
  res.status(200).json({ url, token: pass(key, secret, room, id), id });
}
