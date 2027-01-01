import { DurableObject } from 'cloudflare:workers';
import { household, Pace } from './pace.js';
import { admits, whose } from './pass.js';

const KEY = 'peerjs';
const ALIVE = 75000;
const SWEEP = 30000;
const HEARTBEAT = '{"type":"HEARTBEAT"}';
const RELAYED = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const LINES = 120, OPENINGS = 30, KNOCKS = 60, LOOKS = 120, NOTICES = 60;
const LISTED = 5, PAGE = 6, FRESH = 2000;
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const TOO_MANY = { type: 'ERROR', payload: { msg: 'Too many tries' } };
const STRANGER = { type: 'ERROR', payload: { msg: 'Sign in first' } };
const INFO = { name: 'PeerJS Server', description: 'Midnight Movie Club signalling.', website: 'https://peerjs.com/' };

const origins = (env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const allows = (env, origin) => { const list = origins(env); return list.length === 0 || (origin !== null && list.includes(origin)); };

const ROOM = 'midnight-movie-club-';
const roomOf = (name) => (typeof name === 'string' && name.startsWith(ROOM) ? name.slice(ROOM.length) : null);

const nameless = async (address) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lines ${address}`)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
const isName = (v) => typeof v === 'string' && v.length > 0 && v.length <= 28 && v.trim() === v && !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/u.test(v);
const isAbout = (v) => v === undefined || v === '' || (typeof v === 'string' && v.length <= 80 && v.trim() === v && !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/u.test(v));
const markIn = async (room, account) => (account ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`guest ${room} ${account}`)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('') : '');
const isCount = (v, most) => Number.isInteger(v) && v > 0 && v <= most;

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
    if (url.pathname === '/rooms' && (request.method === 'GET' || request.method === 'POST')) {
      if (origin && !allows(env, origin)) return new Response('Origin not allowed', { status: 403, headers: head });
      if (request.method === 'POST' && !(Number(request.headers.get('Content-Length')) <= 2000)) return new Response('Too much', { status: 413, headers: head });
      const said = await env.BROKER.get(env.BROKER.idFromName('broker')).fetch(request);
      return new Response(said.body, { status: said.status, headers: { ...head, 'Content-Type': 'application/json' } });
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
    this.lines = new Pace(LINES); this.openings = new Pace(OPENINGS); this.knocks = new Pace(KNOCKS);
    this.looks = new Pace(LOOKS); this.notices = new Pace(NOTICES);
  }

  async fetch(request) {
    const url = new URL(request.url), q = url.searchParams;
    const who = await nameless(household(request.headers.get('CF-Connecting-IP') ?? ''));
    if (url.pathname === '/rooms') return request.method === 'POST' ? this.notice(await request.json().catch(() => null), who) : this.look(q, who);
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

    if (!this.lines.takes(who)) return refuse(TOO_MANY);
    const secret = this.env.ROOM_PASS_SECRET, pass = q.get('pass');
    if (secret && !(await admits(secret, pass))) return refuse(STRANGER);
    const account = secret ? await whose(secret, pass) : undefined;
    const held = this.holder(id), before = held?.deserializeAttachment();
    if (roomOf(id) && before?.token !== token && !this.openings.takes(who)) return refuse(TOO_MANY);
    if (held) {
      if (before?.token !== token) return refuse({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } });
      try { held.close(1000, 'replaced'); } catch {}
    }
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, token, who, account, seen: Date.now(), ...(before?.room && { room: before.room }) });
    server.send(JSON.stringify({ type: 'OPEN' }));
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
    return new Response(null, { status: 101, webSocket: client });
  }

  holder(id) {
    return this.ctx.getWebSockets(id).find((ws) => ws.readyState === WebSocket.OPEN) ?? null;
  }

  listed() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => ws.deserializeAttachment()).filter((a) => a?.room);
  }

  isPublic(code) {
    return Boolean(this.holder(ROOM + code)?.deserializeAttachment()?.room);
  }

  inOrder() {
    const now = Date.now();
    if (!this.order || now - this.order.at >= FRESH) {
      const rooms = this.listed().map(({ id, room }) => ({ ...room, code: roomOf(id), name: fold(room.host) }));
      this.order = { at: now, rooms: rooms.sort((a, b) => b.guests - a.guests || (a.code < b.code ? -1 : 1)) };
    }
    return this.order.rooms;
  }

  look(q, who) {
    if (!this.looks.takes(who)) return Response.json({ why: 'too many' }, { status: 429 });
    const v = Number(q.get('v')), seats = Number(q.get('seats')), find = fold((q.get('find') ?? '').slice(0, 28)), from = Math.max(0, Math.trunc(Number(q.get('from'))) || 0);
    const fit = this.inOrder().filter((r) => r.v === v && r.guests < seats && r.name.includes(find));
    return Response.json({ total: fit.length, rooms: fit.slice(from, from + PAGE).map(({ code, host, guests, showing, about }) => ({ code, host, guests, showing, about: about ?? '' })) });
  }

  notice(said, who) {
    const no = (status, why) => Response.json({ why }, { status });
    if (!this.notices.takes(who)) return no(429, 'too many');
    const { code, token, open, host, guests, showing, about, v } = said ?? {};
    if (typeof code !== 'string' || typeof open !== 'boolean' || (open && !(isName(host) && isCount(guests, 64) && isCount(v, 1e6) && isAbout(about) && typeof showing === 'boolean'))) return no(400, 'no sense');
    const ws = this.holder(ROOM + code), me = ws?.deserializeAttachment();
    if (!me || me.token !== token) return no(403, 'not yours');
    if (open && !me.room && this.listed().filter((a) => a.who === me.who).length >= LISTED) return no(429, 'too many rooms');
    ws.serializeAttachment({ ...me, room: open ? { host, guests, showing, v, ...(about && { about }) } : undefined });
    if (open !== Boolean(me.room)) this.order = null;
    return Response.json({ ok: true });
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
      if (!this.knocks.takes(me.who)) { ws.send(JSON.stringify(TOO_MANY)); return; }
      console.log(JSON.stringify({ event: 'knock', room: roomOf(dst), peer: me.id, link: message.payload?.type ?? null }));
    }
    const { payload } = message, out = { type: message.type, src: me.id, dst, payload };
    if (message.type === 'OFFER' && roomOf(dst) && payload?.type === 'data') out.payload = { ...payload, metadata: me.account === undefined ? undefined : { mark: await markIn(roomOf(dst), me.account) } };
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
    if (ws.deserializeAttachment()?.room) this.order = null;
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
