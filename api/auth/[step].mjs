import { createHash, randomBytes } from 'node:crypto';
import { cookieOf, roomPass, seal, signingSecret, STAYS, USER_COOKIE, visitPass, whoIs } from '../_user.mjs';

const WAY_COOKIE = '__Host-mmc-way';
const HOMES = new Set(['www.midnightmovie.club', 'midnight-movie-club.vercel.app', 'localhost:3000']);

const DOORS = {
  google: {
    ask: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    me: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid profile', prompt: 'select_account',
    keys: () => [process.env.GOOGLE_CLIENT_ID?.trim(), process.env.GOOGLE_CLIENT_SECRET?.trim()],
    read: (me) => ({ id: me.sub, name: me.given_name || me.name }),
  },
  discord: {
    ask: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token',
    me: 'https://discord.com/api/users/@me', scope: 'identify', prompt: 'none',
    keys: () => [process.env.DISCORD_CLIENT_ID?.trim(), process.env.DISCORD_CLIENT_SECRET?.trim()],
    read: (me) => ({ id: me.id, name: me.global_name || me.username }),
  },
};

const isOpen = (name) => Object.hasOwn(DOORS, name) && DOORS[name].keys().every(Boolean) && signingSecret() !== null;
const homeOf = (req) => { const host = req.headers.host; return HOMES.has(host) ? `${host.startsWith('localhost') ? 'http' : 'https'}://${host}` : null; };
const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const backTo = (home, name) => `${home}/api/auth/${name}`;

async function whoCame(name, { code, verifier, redirect }) {
  const door = DOORS[name], [client, secret] = door.keys();
  const answer = await fetch(door.token, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: client, client_secret: secret, code, code_verifier: verifier, redirect_uri: redirect }).toString(),
  });
  if (!answer.ok) throw new Error(`${name} refused the code: ${answer.status}`);
  const { access_token: pass } = await answer.json();
  const me = await fetch(door.me, { headers: { Authorization: `Bearer ${pass}` }, signal: AbortSignal.timeout(8000) });
  if (!me.ok) throw new Error(`${name} did not say who it is: ${me.status}`);
  const user = door.read(await me.json());
  if (typeof user.id !== 'string' || !user.id) throw new Error(`${name} gave no id`);
  return { id: `${name}:${user.id}`, name: String(user.name ?? '').slice(0, 80) };
}

const CLOSING = `<!doctype html><meta charset="utf-8"><title>Midnight Movie Club</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0e0505;color:#e6c078;font:20px Georgia,serif">
<p>You can close this window and go back to the club.</p>
<script>new BroadcastChannel('mmc-sign-in').postMessage('back');window.close()</script>`;

function start(req, res, home) {
  const name = req.query.with, room = req.query.room;
  if (!isOpen(name)) { res.status(503).json({ error: 'sign-in not configured' }); return; }
  const state = randomBytes(24).toString('base64url'), verifier = randomBytes(32).toString('base64url');
  const to = req.query.page === undefined ? '' : /^[A-Z2-9]{6}$/.test(room) ? `/?room=${room}` : '/';
  const way = Buffer.from(JSON.stringify({ name, state, verifier, to })).toString('base64url');
  const door = DOORS[name];
  res.setHeader('Set-Cookie', cookie(WAY_COOKIE, way, 600));
  res.redirect(302, `${door.ask}?${new URLSearchParams({
    response_type: 'code', client_id: door.keys()[0], redirect_uri: backTo(home, name), scope: door.scope, prompt: door.prompt,
    state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  })}`);
}

async function finish(req, res, home, name) {
  let way = null;
  try { way = JSON.parse(Buffer.from(cookieOf(req, WAY_COOKIE) ?? '', 'base64url').toString()); } catch {}
  const set = [cookie(WAY_COOKIE, '', 0)];
  const { code, state } = req.query;
  if (!way || way.name !== name || typeof state !== 'string' || state !== way.state) {
    res.setHeader('Set-Cookie', set);
    res.status(400).json({ error: 'this sign-in was not started here, or took too long' });
    return;
  }
  if (typeof code === 'string' && isOpen(name)) {
    try {
      const user = await whoCame(name, { code, verifier: way.verifier, redirect: backTo(home, name) });
      set.push(cookie(USER_COOKIE, seal(user, signingSecret()), STAYS));
    } catch (e) { console.error(JSON.stringify({ mmc: 'sign-in', with: name, why: e.message })); }
  }
  res.setHeader('Set-Cookie', set);
  if (way.to) { res.redirect(302, way.to); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(CLOSING);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { step } = req.query, home = homeOf(req);
  if (step === 'leave') {
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
    let from = '';
    try { from = new URL(req.headers.origin ?? '').host; } catch {}
    if (!from || from !== req.headers.host) { res.status(403).json({ error: 'not from this site' }); return; }
    res.setHeader('Set-Cookie', cookie(USER_COOKIE, '', 0));
    res.status(200).json({});
    return;
  }
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  if (step === 'me') {
    const user = whoIs(req), pass = user && roomPass(user.id), visit = user && visitPass(user);
    res.status(200).json({ user, doors: home ? Object.keys(DOORS).filter(isOpen) : [], ...(pass && { pass }), ...(visit && { visit }) });
    return;
  }
  if (!home) { res.status(404).json({ error: 'no sign-in at this address' }); return; }
  if (step === 'start') { start(req, res, home); return; }
  if (Object.hasOwn(DOORS, step)) { await finish(req, res, home, step); return; }
  res.status(404).json({ error: 'no such step' });
}
