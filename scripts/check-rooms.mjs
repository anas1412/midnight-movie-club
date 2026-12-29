import WebSocket from 'ws';

const args = process.argv.slice(2), sweep = args.includes('--sweep');
const base = new URL(args.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:9000');
const allowed = args.find((a) => a.startsWith('--origin='))?.slice('--origin='.length) ?? 'http://127.0.0.1:5173';
const wsBase = `${base.protocol === 'https:' ? 'wss' : 'ws'}://${base.host}/peerjs?key=peerjs`;
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

function open(id, token, origin = allowed) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}&id=${id}&token=${token}&version=1.5.5`, { headers: { Origin: origin } });
    const got = [];
    ws.on('message', (d) => got.push(JSON.parse(String(d))));
    ws.on('open', () => resolve({ ws, got }));
    ws.on('error', reject);
  });
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const types = (got) => got.map((m) => m.type);

const health = await fetch(new URL('/health', base), { headers: { Origin: allowed } });
check(health.ok && (await health.json()).ok === true, 'GET /health');
const id = await fetch(new URL('/peerjs/id', base), { headers: { Origin: allowed } });
check(id.ok && /^[0-9a-f-]{36}$/.test(await id.text()), 'GET /peerjs/id gives a fresh id');

const a = await open('room-A', 'tokA');
await pause(300);
check(types(a.got).join() === 'OPEN', 'a new name is told OPEN');

const thief = await open('room-A', 'other');
await pause(300);
check(types(thief.got).join() === 'ID-TAKEN', 'someone else asking for a held name is told ID-TAKEN');

const b = await open('guest-B', 'tokB');
await pause(300);
b.ws.send(JSON.stringify({ type: 'OFFER', dst: 'room-A', payload: { sdp: 'x', connectionId: 'c1' } }));
await pause(300);
const offer = a.got.find((m) => m.type === 'OFFER');
check(offer?.src === 'guest-B' && offer?.payload?.sdp === 'x', 'an offer reaches its name, with the sender filled in');
a.ws.send(JSON.stringify({ type: 'ANSWER', dst: 'guest-B', payload: { sdp: 'y' } }));
await pause(300);
check(b.got.some((m) => m.type === 'ANSWER' && m.src === 'room-A'), 'the answer comes back');

b.ws.send(JSON.stringify({ type: 'OFFER', dst: 'nobody', payload: {} }));
await pause(300);
const expire = b.got.find((m) => m.type === 'EXPIRE');
check(expire?.src === 'nobody', 'an offer to a name nobody holds comes back EXPIRE at once');

b.ws.send('{"type":"HEARTBEAT"}');
await pause(300);
check(b.ws.readyState === WebSocket.OPEN, 'a heartbeat keeps the socket open');

const again = await open('room-A', 'tokA');
await pause(300);
check(types(again.got).join() === 'OPEN', 'the holder coming back with its token gets its name again');

a.ws.terminate(); again.ws.close();
await pause(500);
const next = await open('room-A', 'tokC');
await pause(300);
check(types(next.got).join() === 'OPEN', 'a name is free once its holder closes');

const rooms = async () => (await (await fetch(new URL('/rooms?v=1&seats=9&find=check', base), { headers: { Origin: allowed } })).json()).rooms.filter((r) => r.code === 'CHECK2');
const notice = async (token, open) => (await fetch(new URL('/rooms', base), { method: 'POST', headers: { Origin: allowed, 'Content-Type': 'text/plain' }, body: JSON.stringify({ code: 'CHECK2', token, open, host: 'Check', guests: 1, showing: false, v: 1 }) })).status;
const host = await open('midnight-movie-club-CHECK2', 'tokH');
await pause(300);
check((await rooms()).length === 0, 'a room is on no list until its host asks');
check((await notice('wrong', true)) === 403 && (await notice('tokH', true)) === 200 && (await rooms())[0]?.host === 'Check', 'a public room is listed, for its own host alone');
check((await notice('tokH', false)) === 200 && (await rooms()).length === 0, 'and is off the list once it is private');
await notice('tokH', true); host.ws.close(); await pause(500);
check((await rooms()).length === 0, 'and once its host is gone');

let refused = false;
await open('x', 'y', 'https://evil.example').catch(() => { refused = true; });
check(refused || process.env.ANY_ORIGIN === '1', 'a page from another site is refused (skip with ANY_ORIGIN=1 for `wrangler dev`)');

for (const s of [b, next, thief]) s.ws.close();

if (sweep) {
  const live = await open('sweep-live', 'l'), silent = await open('sweep-silent', 's');
  const t0 = Date.now();
  let silentGone = -1;
  silent.ws.on('close', () => { silentGone = Date.now() - t0; });
  const beat = setInterval(() => live.ws.send('{"type":"HEARTBEAT"}'), 5000);
  await pause(125000);
  clearInterval(beat);
  check(silentGone > 70000 && silentGone < 110000, `a silent name is let go after about 75 s (took ${(silentGone / 1000).toFixed(1)} s)`);
  check(live.ws.readyState === WebSocket.OPEN, 'a name that sends heartbeats is kept');
  live.ws.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
