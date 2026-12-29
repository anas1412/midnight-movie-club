import { createHmac, timingSafeEqual } from 'node:crypto';
import { paced } from './_paced.mjs';

const BASE = 'https://rtc.live.cloudflare.com/v1/apps';
const KINDS = ['voice', 'film', 'sound'];
const MOST = 16;

const isRoom = (v) => typeof v === 'string' && /^[a-z0-9]{32}$/.test(v);
const isSession = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(v);
const isSdp = (v) => typeof v === 'string' && v.startsWith('v=0') && v.length < 100000;
const isMid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(v);
const isName = (v) => typeof v === 'string' && /^(voice|film|sound)-[a-z0-9]{4,16}$/.test(v);
const list = (v, ok) => Array.isArray(v) && v.length > 0 && v.length <= MOST * 2 && v.every(ok);

export const slip = (secret, kind, room, session) => createHmac('sha256', secret).update(`${kind}:${room}:${session}`).digest('base64url').slice(0, 32);

const matches = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const within = paced(600);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  let from = '';
  try { from = new URL(req.headers.origin ?? '').host; } catch {}
  if (!from || from !== req.headers.host) { res.status(403).json({ error: 'not from this site' }); return; }
  if (!within(req, res)) return;

  const app = process.env.REALTIME_APP_ID?.trim(), secret = process.env.REALTIME_APP_SECRET?.trim();
  if (!app || !secret) { res.status(503).json({ error: 'studio not configured' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const room = body?.room;
  if (!isRoom(room)) { res.status(400).json({ error: 'no such room' }); return; }

  const cloud = async (method, path, data) => {
    let answer, out;
    try {
      answer = await fetch(`${BASE}/${encodeURIComponent(app)}/sessions/${path}`, {
        method, headers: { Authorization: `Bearer ${secret}`, ...(data && { 'Content-Type': 'application/json' }) },
        ...(data && { body: JSON.stringify(data) }), signal: AbortSignal.timeout(8000),
      });
      out = await answer.json();
    } catch { throw new Refused(502, 'studio unreachable'); }
    if (!answer.ok || out?.errorCode) throw new Refused(502, `studio refused: ${answer.status} ${out?.errorCode ?? ''}`.trim());
    return out;
  };
  const mine = () => {
    if (!isSession(body.session) || !matches(body.own, slip(secret, 'own', room, body.session))) throw new Refused(403, 'not your session');
    return body.session;
  };
  const open = async () => {
    const { sessionId } = await cloud('POST', 'new');
    if (!isSession(sessionId)) throw new Refused(502, 'studio gave no session');
    return { session: sessionId, own: slip(secret, 'own', room, sessionId), id: `${sessionId}.${slip(secret, 'see', room, sessionId)}` };
  };
  const send = async (session) => {
    if (!isSdp(body.sdp) || !list(body.tracks, (t) => isMid(t?.mid) && isName(t?.name))) throw new Refused(400, 'nothing to send');
    const out = await cloud('POST', `${session}/tracks/new`, {
      sessionDescription: { type: 'offer', sdp: body.sdp },
      tracks: body.tracks.map((t) => ({ location: 'local', mid: t.mid, trackName: t.name })),
    });
    const bad = out.tracks?.find((t) => t.errorCode);
    if (bad || !out.sessionDescription) throw new Refused(502, `studio refused a track: ${bad?.errorCode ?? 'no answer'}`);
    return out.sessionDescription.sdp;
  };

  const ops = {
    async open() {
      const s = await open();
      return { ...s, sdp: await send(s.session) };
    },
    async push() { return { sdp: await send(mine()) }; },
    async drop() {
      const session = mine();
      if (!list(body.mids, isMid)) throw new Refused(400, 'nothing to drop');
      const offer = isSdp(body.sdp);
      const out = await cloud('PUT', `${session}/tracks/close`, {
        tracks: body.mids.map((mid) => ({ mid })), force: !offer,
        ...(offer && { sessionDescription: { type: 'offer', sdp: body.sdp } }),
      });
      return { sdp: out.sessionDescription?.sdp ?? null };
    },
    async pull() {
      if (!list(body.want, (w) => typeof w?.id === 'string' && (w.kind === 'voice' || w.kind === 'film'))) throw new Refused(400, 'nothing to receive');
      const want = body.want.map((w) => {
        const dot = w.id.lastIndexOf('.'), session = w.id.slice(0, dot);
        if (!isSession(session) || !matches(w.id.slice(dot + 1), slip(secret, 'see', room, session))) throw new Refused(403, 'not in this room');
        return { ...w, session };
      });
      let line = body.session ? { session: mine() } : null;
      const now = new Map();
      await Promise.all([...new Set(want.map((w) => w.session))].map(async (s) => {
        const out = await cloud('GET', s).catch(() => null);
        now.set(s, (out?.tracks ?? []).filter((t) => t.location === 'local' && t.status === 'active' && isName(t.trackName)));
      }));
      const latest = (s, kind) => now.get(s).map((t) => t.trackName).filter((n) => n.startsWith(`${kind}-`)).sort().at(-1);
      const same = [], ask = [];
      for (const w of want) {
        const name = latest(w.session, w.kind);
        if (!name) continue;
        if (name === w.have) { same.push({ id: w.id, kind: w.kind }); continue; }
        ask.push({ w, name });
        const sound = w.kind === 'film' && latest(w.session, 'sound');
        if (sound) ask.push({ w, name: sound });
      }
      if (!ask.length) return { same, got: [], sdp: null };
      line ??= await open();
      const out = await cloud('POST', `${line.session}/tracks/new`, {
        tracks: ask.map(({ w, name }) => ({
          location: 'remote', sessionId: w.session, trackName: name,
        })),
      });
      const got = (out.tracks ?? []).filter((t) => !t.errorCode && isMid(t.mid)).flatMap((t) => {
        const a = ask.find((x) => x.name === t.trackName && x.w.session === t.sessionId);
        return a ? [{ id: a.w.id, kind: KINDS.find((k) => a.name.startsWith(`${k}-`)), name: a.name, mid: t.mid }] : [];
      });
      return { session: line.session, own: line.own ?? body.own, same, got, sdp: out.sessionDescription?.type === 'offer' ? out.sessionDescription.sdp : null };
    },
    async answer() {
      const session = mine();
      if (!isSdp(body.sdp)) throw new Refused(400, 'no answer');
      await cloud('PUT', `${session}/renegotiate`, { sessionDescription: { type: 'answer', sdp: body.sdp } });
      return {};
    },
  };
  if (!Object.hasOwn(ops, body.op)) { res.status(400).json({ error: 'no such request' }); return; }
  try { res.status(200).json(await ops[body.op]()); }
  catch (e) {
    if (!(e instanceof Refused)) throw e;
    res.status(e.status).json({ error: e.message });
  }
}
