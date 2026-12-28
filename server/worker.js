import { DurableObject } from 'cloudflare:workers';

const KEY = 'peerjs';
const ALIVE = 75000;
const SWEEP = 30000;
const HEARTBEAT = '{"type":"HEARTBEAT"}';
const RELAYED = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const INFO = { name: 'PeerJS Server', description: 'Midnight Movie Club signalling.', website: 'https://peerjs.com/' };

const origins = (env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const allows = (env, origin) => { const list = origins(env); return list.length === 0 || (origin !== null && list.includes(origin)); };

const ROOM = 'midnight-movie-club-';
const roomOf = (name) => (typeof name === 'string' && name.startsWith(ROOM) ? name.slice(ROOM.length) : null);

function logConnect(url, request) {
  const id = url.searchParams.get('id');
  const room = roomOf(id), cf = request.cf ?? {};
  console.log(JSON.stringify({
    event: room ? 'host' : 'connect',
    room,
    peer: room ? null : id,
    country: cf.country ?? null,
    city: cf.city ?? null,
    region: cf.region ?? null,
    network: cf.asOrganization ?? null,
    asn: cf.asn ?? null,
    browser: request.headers.get('User-Agent'),
  }));
}

function cors(env, origin) {
  if (!origin || !allows(env, origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin');
    const head = { 'Cache-Control': 'no-store', ...cors(env, origin) };
    if (url.pathname === '/peerjs') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426, headers: head });
      if (!allows(env, origin)) return new Response('Origin not allowed', { status: 403, headers: head });
      logConnect(url, request);
      return env.BROKER.get(env.BROKER.idFromName('broker')).fetch(request);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET' } });
    if (request.method !== 'GET') return new Response('GET only', { status: 405, headers: head });
    if (origin && !allows(env, origin)) return new Response('Origin not allowed', { status: 403, headers: head });
    if (url.pathname === '/' ) return Response.json(INFO, { headers: head });
    if (url.pathname === '/health') return Response.json({ ok: true }, { headers: head });
    if (url.pathname === `/${KEY}/id`) return new Response(crypto.randomUUID(), { headers: { ...head, 'Content-Type': 'text/html' } });
    if (url.pathname === `/${KEY}/peers`) return new Response('Unauthorized', { status: 401, headers: head });
    return new Response('Not found', { status: 404, headers: head });
  },
};

export class Broker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(HEARTBEAT, HEARTBEAT));
  }

  async fetch(request) {
    const q = new URL(request.url).searchParams;
    const id = q.get('id'), token = q.get('token'), key = q.get('key');
    const [client, server] = Object.values(new WebSocketPair());
    const refuse = (message) => {
      server.accept();
      server.send(JSON.stringify(message));
      server.close(1000, 'refused');
      return new Response(null, { status: 101, webSocket: client });
    };
    if (!id || !token || !key) return refuse({ type: 'ERROR', payload: { msg: 'No id, token, or key supplied to websocket server' } });
    if (key !== KEY) return refuse({ type: 'ERROR', payload: { msg: 'Invalid key provided' } });
    if (id.length > 128 || token.length > 128) return refuse({ type: 'ERROR', payload: { msg: 'Invalid id or token' } });

    const held = this.holder(id);
    if (held) {
      if (held.deserializeAttachment()?.token !== token) return refuse({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } });
      try { held.close(1000, 'replaced'); } catch {}
    }
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, token, seen: Date.now() });
    server.send(JSON.stringify({ type: 'OPEN' }));
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
    return new Response(null, { status: 101, webSocket: client });
  }

  holder(id) {
    return this.ctx.getWebSockets(id).find((ws) => ws.readyState === WebSocket.OPEN) ?? null;
  }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment();
    if (!me || typeof data !== 'string' || data.length > 65536) return;
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (message?.type === 'HEARTBEAT') { ws.serializeAttachment({ ...me, seen: Date.now() }); return; }
    if (!RELAYED.has(message?.type)) return;
    const dst = typeof message.dst === 'string' ? message.dst : null;
    if (!dst) { if (message.type === 'LEAVE') ws.close(1000, 'left'); return; }
    if (message.type === 'OFFER' && roomOf(dst)) {
      console.log(JSON.stringify({ event: 'knock', room: roomOf(dst), peer: me.id, link: message.payload?.type ?? null }));
    }
    const out = { type: message.type, src: me.id, dst, payload: message.payload };
    const there = this.holder(dst);
    if (there) {
      try { there.send(JSON.stringify(out)); return; } catch {
        try { there.close(1011, 'dead'); } catch {}
        ws.send(JSON.stringify({ type: 'LEAVE', src: dst, dst: me.id }));
        return;
      }
    }
    if (message.type === 'OFFER') ws.send(JSON.stringify({ type: 'EXPIRE', src: dst, dst: me.id }));
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code === 1005 ? 1000 : code, reason); } catch {}
  }

  async webSocketError(ws) {
    try { ws.close(1011, 'error'); } catch {}
  }

  async alarm() {
    const now = Date.now(), sockets = this.ctx.getWebSockets();
    for (const ws of sockets) {
      const me = ws.deserializeAttachment();
      const echoed = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      const seen = Math.max(me?.seen ?? 0, echoed);
      if (now - seen > ALIVE) { try { ws.close(1001, 'silent'); } catch {} }
    }
    if (this.ctx.getWebSockets().length > 0) await this.ctx.storage.setAlarm(now + SWEEP);
  }
}
