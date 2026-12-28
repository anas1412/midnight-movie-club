import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';

const BROWSERS = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const KEYS = { Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], ArrowRight: ['ArrowRight', 39] };
const soft = process.argv.includes('--software'), LOAD = soft ? 400 : 90, SLOW = soft ? 6 : 1, PATIENCE = soft ? 12 : 1;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const path = BROWSERS.find((p) => p && existsSync(p));
if (!path) { console.error('No Chrome or Edge found. Set BROWSER_PATH to one'); process.exit(2); }
if (!existsSync('dist/index.html')) { console.error('Nothing is built yet: npm run build'); process.exit(2); }

const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`, profile = mkdtempSync(join(tmpdir(), 'playtest-'));
const browser = spawn(path, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1280,720', '--no-first-run', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebGPU'] : []), ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const devtools = await new Promise((resolve, reject) => {
  let said = '';
  browser.stderr.on('data', (d) => { said += d; const m = /ws:\/\/[^/]+/.exec(said); if (m) resolve(m[0].replace('ws', 'http')); });
  browser.on('exit', () => reject(new Error(`The browser did not start: ${said}`)));
});
const page = (await (await fetch(`${devtools}/json`)).json()).find((t) => t.type === 'page');
const line = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), wrong = [];
await new Promise((r) => { line.onopen = r; });
let id = 0;
line.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.method === 'Runtime.exceptionThrown') wrong.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') wrong.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Network.responseReceived' && m.params.response.url.startsWith(url) && m.params.response.status >= 400) wrong.push(`${m.params.response.status} ${m.params.response.url}`);
  waiting.get(m.id)?.(m); waiting.delete(m.id);
};
const send = (method, params = {}) => new Promise((resolve, reject) => { waiting.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result))); line.send(JSON.stringify({ id, method, params })); });
const ask = async (expression) => {
  const r = await send('Runtime.evaluate', { expression: `(() => { const g = window.game; return (${expression}); })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'failed');
  return r.result.value;
};
const key = async (code, down) => {
  const [name, n] = KEYS[code] ?? [code.replace(/Key|Digit/, '').toLowerCase(), code.at(-1).charCodeAt(0)];
  const text = down && name.length === 1 ? name : undefined;
  await send('Input.dispatchKeyEvent', { type: !down ? 'keyUp' : text ? 'keyDown' : 'rawKeyDown', code, key: name, text, windowsVirtualKeyCode: n });
};
const press = async (code) => { await key(code, true); await sleep(60 * SLOW); await key(code, false); };

let failed = 0;
const finish = async (late = false) => {
  if (late) { failed++; console.log('FAIL it took far too long'); }
  if (wrong.length && !failed) { failed++; console.log(`FAIL something went wrong in between:\n     ${wrong.join('\n     ')}`); }
  console.log(failed ? `${failed} of the steps failed` : 'The whole evening went well');
  const over = new Promise((r) => browser.on('exit', r));
  void send('Browser.close').catch(() => {});
  await Promise.race([over, sleep(5000)]);
  browser.kill();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  process.exit(failed ? 1 : 0);
};
setTimeout(() => void finish(true), (soft ? 1200 : 180) * 1000);
const step = async (what, act, wanted, seconds = 12) => {
  const from = Date.now(), before = wrong.length;
  let why = '', ok = false;
  try {
    await act();
    while (!ok && Date.now() - from < seconds * 1000 * PATIENCE) { ok = Boolean(await ask(wanted).catch((e) => { why = e.message; return false; })); if (!ok) await sleep(100); }
  } catch (e) { why = e.message; }
  const news = wrong.slice(before);
  if (!ok || news.length) failed++;
  console.log(`${ok && !news.length ? 'ok  ' : 'FAIL'} ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)${ok ? '' : `\n     never true: ${wanted}${why && ` (${why.split('\n')[0]})`}`}${news.map((n) => `\n     ${n}`).join('')}`);
  if (!ok) console.log(`     how it stood: ${await ask(HOW).catch((e) => e.message)}`);
  if (!ok) { mkdirSync('playtest', { recursive: true }); const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`playtest/${what.replace(/\W+/g, '-')}.jpg`, Buffer.from(shot.data, 'base64')); }
  return ok;
};
const stand = (x, z, yaw) => ask(`(g.player.standAt(${x}, ${z}, ${yaw}), g.view.yaw = ${yaw} + Math.PI, true)`);
const nothing = async () => {};
const HOW = "JSON.stringify({ state: g?.state.current, walk: Boolean(g?.walk), level: g?.level, name: document.querySelector('.arrival-field')?.value, focus: document.activeElement?.className || document.activeElement?.tagName, mouse: Boolean(document.pointerLockElement), at: g && [g.player.x, g.player.z].map((n) => Math.round(n * 10) / 10), frame: g?.engine.time })";

const arrive = async () => {
  await step('E pressed before the name plate shows opens nothing, and the cursor is in the plate once it does', () => press('KeyE'), "g.state.current === 'title' && document.querySelector('.arrival-note').textContent.includes('Write your name') && document.activeElement.className === 'arrival-field'");
  await step('a name is typed without the keys doing anything', async () => { for (const c of 'EDNA') await press(`Key${c}`); await press('Enter'); }, "g.state.current === 'title' && document.querySelector('.arrival-field').value === 'edna'");
  const was = await ask('g.player.character.name');
  await step('another guest is chosen', () => press('ArrowRight'), `g.player.character.name !== ${JSON.stringify(was)}`);
  return step('E opens the door and walks in', () => press('KeyE'), "g.state.current === 'room' && !g.walk", 30);
};

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
if (soft) await send('Emulation.setDeviceMetricsOverride', { width: 384, height: 216, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('DOMContentLoaded', () => { const late = document.createElement('style'); late.textContent = '.arrival.on { transition-delay: 1.5s }'; document.head.append(late); })" });
let from;
const doors = await step('the house loads and shows its door', () => send('Page.navigate', { url }), "g.state.current === 'title' && !document.querySelector('#loading:not(.gone)')", LOAD / PATIENCE);
if (doors && await arrive()) {
  await step('the hall is what is there', nothing, "g.level === 'hall' && Number.isFinite(g.player.x) && Number.isFinite(g.player.z)");
  await stand(1, 1.5, Math.PI); from = await ask('g.player.z');
  await step('W walks the way they look', () => key('KeyW', true), `Math.abs(g.player.z - ${from}) > 0.5`);
  await sleep(2500 * SLOW);
  from = await ask('g.player.z'); await sleep(500 * SLOW);
  await step('and something stops them in the end', nothing, `Math.abs(g.player.z - ${from}) < 0.05 && Math.abs(g.player.x) < 6 && Math.abs(g.player.z) < 6`);
  await key('KeyW', false);
  await stand(1, 1.5, Math.PI);
  await step('Space jumps', () => press('Space'), 'g.player.aloft');
  await step('and lands', nothing, '!g.player.aloft');
  await stand(2.55, -3.1, Math.PI);
  await step('E at the bar opens its list', () => press('KeyE'), 'g.pastimes.still');
  await step('E again mixes a drink', () => press('KeyE'), "g.player.hold?.what === 'glass'", 25);
  await step('R drinks from it', () => press('KeyR'), 'g.player.hold.left < 1');
  await step('X puts it down', () => press('KeyX'), 'g.player.hold === null');
  await step('they go upstairs', () => ask("(g.climb('up'), true)"), "g.level === 'cinema' && !g.walk", 30);
  await step('E sits down in the chair before them', async () => { await ask('(() => { const s = g.player.seats[0], yaw = s.yaw; g.player.standAt(s.x + Math.sin(yaw) * 0.95, s.z + Math.cos(yaw) * 0.95, yaw + Math.PI); g.view.yaw = yaw; return true; })()'); await press('KeyE'); }, 'g.player.seat === g.player.seats[0] && !g.player.underWay');
  await step('E gets up', () => press('KeyE'), 'g.player.seat === null && !g.player.underWay');
  await step('T opens sharing', () => press('KeyT'), 'g.shareBox.open');
  await step('Escape shuts it again', () => press('Escape'), "!g.shareBox.open && g.state.current === 'room'");
  await step('Escape opens the menu', () => press('Escape'), "g.state.current === 'paused'");
  await step('and Escape goes back to the room', () => press('Escape'), "g.state.current === 'room'");
  await step('they leave by the door', () => ask('(g.leave(), true)'), "g.state.current === 'title'", 30);
  await step('every guest is still in one piece', nothing, 'g.players.every((p) => [p.x, p.z, p.floor, p.yaw].every(Number.isFinite))');
}
await sleep(500);
await finish();
