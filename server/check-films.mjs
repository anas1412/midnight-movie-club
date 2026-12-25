// Checks a running film store. Usage: node check-films.mjs [http://127.0.0.1:9001] [--origin=<allowed page origin>]
// Start a local one first with `npm run films`. What it writes it takes out again.
const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:9001';
const Origin = args.find((a) => a.startsWith('--origin='))?.slice('--origin='.length) ?? 'http://127.0.0.1:5173';
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const call = (method, path, headers = {}, body) => fetch(base + path, { method, headers: { Origin, ...headers }, body });

const free = (await (await call('GET', '/room')).json()).free;
check(free > 0, `GET /room says how much is free (${(free / 1e9).toFixed(1)} GB)`);
check((await call('POST', '/probe', {}, new Uint8Array(1e6))).ok, 'POST /probe takes a megabyte');
check((await call('POST', '/films', {}, JSON.stringify({ size: 1e12 }))).status === 400, 'a film larger than any may be is refused');
const film = await (await call('POST', '/films', {}, JSON.stringify({ size: 3000 }))).json();
check(/^[a-z0-9]{32}$/.test(film.id) && /^[a-z0-9]{32}$/.test(film.key), 'POST /films gives a name and a key');
const at = `/films/${film.id}`, mine = { 'X-Key': film.key };
check((await call('PUT', at, { ...mine, 'X-Name': 'seg-1.m4s' }, new Uint8Array(2000).fill(7))).ok, 'a piece is taken in');
const back = await call('GET', `${at}/seg-1.m4s`);
check(back.ok && new Uint8Array(await back.arrayBuffer()).every((b) => b === 7) && back.headers.get('content-type') === 'video/mp4', 'and comes back as it was');
check(back.headers.get('access-control-allow-origin') === Origin, 'for the page that asked');
check((await call('PUT', at, { 'X-Key': 'x', 'X-Name': 'seg-2.m4s' }, 'x')).status === 403, 'nobody else can add to it');
check((await call('PUT', at, { ...mine, 'X-Name': '../seg.m4s' }, 'x')).status === 400, 'a strange name is refused');
check((await call('PUT', at, { ...mine, 'X-Name': 'seg-2.m4s' }, new Uint8Array(1500))).status === 507, 'nor can it grow past what it asked for');
check((await call('PUT', at, { ...mine, 'X-Name': 'list.m3u8' }, 'a')).ok && (await call('PUT', at, { ...mine, 'X-Name': 'list.m3u8' }, 'bb')).ok && (await (await call('GET', `${at}/list.m3u8`)).text()) === 'bb', 'the list can be written again');
check((await call('POST', at)).ok && (await call('POST', `/films/${'0'.repeat(32)}`)).status === 404, 'a room can say it still wants it');
check((await call('DELETE', at, { 'X-Key': 'x' })).status === 403, 'nobody else can take it out');
check((await call('DELETE', at, mine)).ok && (await call('GET', `${at}/seg-1.m4s`)).status === 404, 'its sharer can, and it is gone');
check((await (await call('GET', '/room')).json()).free === free, 'and its place is free again');
if (args.some((a) => a.startsWith('--origin='))) check((await fetch(`${base}/room`, { headers: { Origin: 'https://example.com' } })).status === 403, 'another site is turned away');
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
