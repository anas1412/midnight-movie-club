const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:9002';
const option = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const Origin = option('origin', 'http://127.0.0.1:5173'), key = process.env.STATS_KEY ?? 'only-on-this-computer';
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const page = crypto.randomUUID().replaceAll('-', '');
const visit = (more, from = Origin) => fetch(`${base}/visit`, { method: 'POST', headers: { Origin: from, 'Content-Type': 'text/plain' }, body: JSON.stringify({ page, room: '', spent: {}, leaving: false, ...more }) });
const report = (k = key) => fetch(`${base}/report?days=7`, { headers: { Authorization: `Bearer ${k}` } });

check((await visit({}, 'https://evil.example')).status === 403, 'a visit from another site is refused');
check((await visit({ page: 'x' })).status === 400, 'nonsense is refused');
check((await fetch(base)).headers.get('content-type')?.startsWith('text/html'), 'the page with the numbers is there');
check((await report('wrong')).status === 401, 'and shows nothing without the key');
if (args.includes('--write')) {
  check((await visit({ room: 'ABC234' })).status === 204, 'a visit is taken in');
  const there = await (await report()).json();
  check(there.now.people === 1 && there.now.rooms === 1 && there.today === 1, 'and counted at once');
  check((await visit({ spent: { house: 20, piano: 5 }, leaving: true })).status === 204, 'leaving is taken in');
  const after = await (await report()).json();
  check(after.now.people === 0 && after.today === 1 && after.doing.some((d) => d.what === 'piano' && d.seconds >= 5), 'with the time spent');
} else {
  const res = await report();
  check(res.ok && (await res.json()).days.length === 7, 'the key opens them');
}
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
