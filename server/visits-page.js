const STYLE = `
:root { color-scheme: dark; --back: #111; --surface: #191919; --line: #333; --ink: #efefef; --soft: #9c9c9c; --back-again: #338ced; --fresh: #e76624; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--back); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }
main { max-width: 1000px; margin: 0 auto; padding: 32px 20px 64px; }
header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 20px; }
h1 { font: 600 24px/1.2 Georgia, serif; margin: 0; }
h2 { font-size: 15px; font-weight: 600; margin: 0 0 4px; }
section { background: var(--surface); border-radius: 10px; padding: 18px; margin-top: 16px; }
[hidden] { display: none !important; }
button, input { font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 7px; padding: 7px 13px; }
button { cursor: pointer; }
button[aria-pressed=true] { background: var(--ink); color: var(--back); }
.soft { color: var(--soft); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
.tile { background: var(--surface); border-radius: 10px; padding: 14px 16px; }
.tile b { display: block; font-size: 30px; line-height: 1.2; font-weight: 600; }
.key { display: inline-flex; align-items: center; gap: 6px; margin-right: 16px; color: var(--soft); }
.key i { width: 10px; height: 10px; border-radius: 3px; }
.plot { position: relative; height: 180px; margin: 14px 0 24px 40px; border-bottom: 1px solid var(--line); }
.tick { position: absolute; left: 0; right: 0; border-top: 1px solid #262626; }
.tick span { position: absolute; right: 100%; margin-right: 8px; top: -11px; color: var(--soft); font-size: 12px; white-space: nowrap; }
.columns { position: absolute; inset: 0; display: flex; }
.column { flex: 1; min-width: 0; position: relative; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 2px; outline-offset: -1px; }
.column:hover, .column:focus-visible { background: #ffffff0d; }
.column i { display: block; width: 70%; max-width: 24px; }
.column i:first-of-type { border-radius: 4px 4px 0 0; }
.column span { position: absolute; top: 100%; margin-top: 5px; color: var(--soft); font-size: 12px; white-space: nowrap; }
.bars { display: grid; grid-template-columns: max-content max-content 1fr; gap: 8px 14px; align-items: center; margin-top: 12px; }
.bar { white-space: nowrap; display: flex; align-items: center; gap: 8px; }
.bar i { flex: none; height: 16px; min-width: 2px; background: var(--back-again); border-radius: 0 4px 4px 0; }
.here { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #0aac23; margin-right: 6px; }
#members-table td, #members-table th { text-align: left; vertical-align: top; }
#members-table td:last-child { white-space: normal; min-width: 240px; }
#tip { position: fixed; pointer-events: none; background: #000; border: 1px solid var(--line); border-radius: 7px; padding: 8px 11px; font-size: 13px; white-space: pre-line; z-index: 2; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { text-align: right; padding: 5px 10px; border-top: 1px solid var(--line); font-weight: 400; white-space: nowrap; }
th { color: var(--soft); border: 0; } th:first-child, td:first-child { text-align: left; }
summary { cursor: pointer; }
`;

const SCRIPT = `
const $ = (id) => document.getElementById(id);
const make = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const NAMES = { house: 'In the house', room: 'In a shared room', video: 'Watching a video file', youtube: 'Watching YouTube', share: 'Watching a shared screen', channels: 'Choosing a TV channel', mic: 'Microphone on', piano: 'At the piano', cards: 'Playing cards', drinks: 'Having a drink', food: 'Eating a snack', books: 'Reading a book' };
const long = (s) => s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h';
const date = (day) => new Date(day + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
let days = 30, key = localStorage.getItem('key') || '', asked = 0;

const DOORS = { google: 'Google', discord: 'Discord' };
const ago = (at) => { const s = Math.max(0, (Date.now() - at) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : date(new Date(at).toISOString().slice(0, 10)); };
const crowd = (n) => n + (n === 1 ? ' person' : ' people');

function hint(e, text) {
  const tip = $('tip');
  const show = () => { const r = e.getBoundingClientRect(); tip.textContent = text; tip.hidden = false; tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px'; };
  const hide = () => { tip.hidden = true; };
  e.tabIndex = 0; e.setAttribute('role', 'img'); e.setAttribute('aria-label', text);
  e.addEventListener('pointerenter', show); e.addEventListener('focus', show); e.addEventListener('pointerleave', hide); e.addEventListener('blur', hide);
}
function step(top, whole) {
  const rough = top / 4, power = 10 ** Math.floor(Math.log10(rough || 1)), nice = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) || 1;
  return whole ? Math.max(1, nice) : nice;
}
function columns(where, list, parts, says, whole) {
  const plot = $(where), most = Math.max(...list.map((d) => parts.reduce((n, p) => n + p.of(d), 0)), whole ? 4 : 0.1), by = step(most, whole), top = Math.ceil(most / by) * by, row = make('div', undefined, 'columns');
  plot.replaceChildren();
  for (let i = 1; i * by <= top + by / 2; i++) { const t = make('div', undefined, 'tick'); t.style.bottom = i * by / top * 100 + '%'; t.append(make('span', String(+(i * by).toFixed(2)))); plot.append(t); }
  const every = Math.ceil(list.length / (innerWidth < 600 ? 4 : 8));
  list.forEach((d, i) => {
    const c = make('div', undefined, 'column');
    for (const p of parts) if (p.of(d)) { const b = make('i'); b.style.height = p.of(d) / top * 100 + '%'; b.style.background = p.colour; c.append(b); }
    if ((list.length - 1 - i) % every === 0) c.append(make('span', date(d.day)));
    hint(c, date(d.day) + '\\n' + says(d));
    row.append(c);
  });
  plot.append(row);
}
function draw(r) {
  $('tiles').replaceChildren(...[['On the site now', r.now.people, r.now.rooms === 1 ? '1 room open' : r.now.rooms + ' rooms open'], ['Today', r.today, 'people'], ['Last 7 days', r.week, 'people'], ['Last 30 days', r.month, 'people'], ['Ever', r.ever, 'people'], ['Came back', r.span.people ? Math.round(r.span.back / r.span.people * 100) + '%' : '–', 'on 2 or more of these ' + days + ' days']].map(([name, n, note]) => {
    const t = make('div', undefined, 'tile'); t.append(make('span', name, 'soft'), make('b', String(n)), make('span', note, 'soft')); return t;
  }));
  columns('people', r.days, [{ of: (d) => d.fresh, colour: 'var(--fresh)' }, { of: (d) => d.people - d.fresh, colour: 'var(--back-again)' }], (d) => d.people + ' people\\n' + d.fresh + ' new\\n' + (d.people - d.fresh) + ' been before', true);
  columns('hours', r.days, [{ of: (d) => d.seconds / 3600, colour: 'var(--back-again)' }], (d) => long(d.seconds) + ' in the house\\n' + d.inside + ' people went in\\n' + d.rooms + ' rooms, ' + d.shared + ' with company', false);
  const most = Math.max(1, ...r.doing.map((d) => d.seconds));
  $('doing').replaceChildren(...r.doing.flatMap((d) => {
    const bar = make('div', undefined, 'bar'), fill = make('i'); fill.style.width = 'calc((100% - 64px) * ' + d.seconds / most + ')';
    bar.append(fill, make('span', long(d.seconds))); hint(bar, NAMES[d.what] + '\\n' + long(d.seconds) + '\\n' + crowd(d.people));
    return [make('span', NAMES[d.what] || d.what), make('span', crowd(d.people), 'soft'), bar];
  }));
  $('nothing').hidden = r.doing.length > 0;
  $('members').replaceChildren(...r.members.map((m) => {
    const row = make('tr'), now = make('td'), of = (what) => m.doing.find((d) => d.what === what)?.seconds || 0, most = m.doing.filter((d) => d.what !== 'house' && d.what !== 'room').slice(0, 3);
    if (m.here) now.append(make('i', undefined, 'here'), 'Here now'); else now.textContent = ago(m.last);
    row.append(make('td', m.name), make('td', DOORS[m.door] || m.door), now, make('td', String(m.days)), make('td', long(of('house'))), make('td', most.map((d) => NAMES[d.what] + ' ' + long(d.seconds)).join(', ') || '–'));
    return row;
  }));
  $('nobody').hidden = r.members.length > 0;
  $('full').hidden = !r.full;
  $('table').replaceChildren(...[...r.days].reverse().map((d) => { const row = make('tr'); row.append(...[date(d.day), d.people, d.fresh, d.inside, long(d.seconds), d.rooms, d.shared].map((v) => make('td', String(v)))); return row; }));
}
async function load() {
  if (!key) return;
  const mine = ++asked;
  const res = await fetch('/report?days=' + days, { headers: { Authorization: 'Bearer ' + key } }).catch(() => null);
  if (mine !== asked) return;
  if (res && res.status === 401) { key = ''; localStorage.removeItem('key'); $('inside').hidden = true; $('door').hidden = false; $('why').textContent = 'That key does not open it.'; return; }
  $('trouble').hidden = Boolean(res && res.ok);
  if (!res || !res.ok) { if ($('inside').hidden) $('why').textContent = 'The numbers could not be fetched. Try again.'; return; }
  const report = await res.json();
  localStorage.setItem('key', key);
  $('door').hidden = true; $('inside').hidden = false;
  draw(report);
}
$('door').addEventListener('submit', (e) => { e.preventDefault(); $('why').textContent = ''; key = $('key').value.trim(); load(); });
for (const b of document.querySelectorAll('[data-days]')) b.addEventListener('click', () => { days = Number(b.dataset.days); for (const o of document.querySelectorAll('[data-days]')) o.setAttribute('aria-pressed', String(o === b)); load(); });
setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
load();
`;

const BODY = `
<main>
<form id="door"><h1>Midnight Movie Club</h1><p class="soft">These numbers are private. Enter the key to see them.</p>
<input id="key" type="password" autocomplete="current-password" aria-label="Key" required> <button>Open</button><p id="why" role="alert"></p></form>
<div id="inside" hidden>
<header><h1>Midnight Movie Club</h1><div><button data-days="7" aria-pressed="false">7 days</button> <button data-days="30" aria-pressed="true">30 days</button> <button data-days="90" aria-pressed="false">90 days</button></div></header>
<p id="trouble" role="alert" hidden>The numbers could not be fetched just now, so these are the last ones.</p>
<p id="full" role="alert" hidden>Today's limit is reached, so nothing more is counted until midnight UTC. The real numbers are higher.</p>
<div id="tiles" class="tiles"></div>
<section><h2>People each day</h2><div><span class="key"><i style="background:var(--fresh)"></i>New</span><span class="key"><i style="background:var(--back-again)"></i>Been before</span></div><div id="people" class="plot"></div></section>
<section><h2>Hours in the house each day</h2><div class="soft">Everyone's time added together</div><div id="hours" class="plot"></div></section>
<section><h2>What people do</h2><div class="soft">Time spent, everyone added together. Things overlap: someone can watch with a drink.</div><div id="doing" class="bars"></div><p id="nothing" class="soft">Nobody has gone in yet.</p></section>
<section><h2>Who has been here</h2><div class="soft">People who signed in, whoever is here now first</div><div class="scroll"><table id="members-table"><thead><tr><th>Name</th><th>Signs in with</th><th>Last seen</th><th>Days</th><th>Time in the house</th><th>Does most</th></tr></thead><tbody id="members"></tbody></table></div><p id="nobody" class="soft">Nobody signed in on these days.</p></section>
<section><details><summary>Every day in numbers</summary><div class="scroll"><table><thead><tr><th>Day (UTC)</th><th>People</th><th>New</th><th>Went in</th><th>Time in the house</th><th>Rooms</th><th>With company</th></tr></thead><tbody id="table"></tbody></table></div></details></section>
<p class="soft">Whoever signs in is one person on any device. Someone who only looks at the front door is counted by browser and network, so again when either changes.</p>
</div></main><div id="tip" hidden></div>`;

export function page() {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Visits: Midnight Movie Club</title><style>${STYLE}</style></head><body>${BODY}<script nonce="${nonce}">${SCRIPT}</script></body></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}
