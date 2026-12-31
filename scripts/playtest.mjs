import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import { openCashier } from './cashier.mjs';
import { openBrowser, sleep, talkTo } from './browser.mjs';

const KEYS = { Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], ArrowRight: ['ArrowRight', 39] };
const soft = process.argv.includes('--software'), LOAD = soft ? 400 : 90, SLOW = soft ? 6 : 1, PATIENCE = soft ? 12 : 1;
const part = process.argv.find((a) => a.startsWith('--part='))?.slice(7) ?? 'all';
if (!['all', 'downstairs', 'upstairs'].includes(part)) { console.error(`There is no part ${part}: downstairs, upstairs or all`); process.exit(2); }
if (!existsSync('dist/index.html')) { console.error('Nothing is built yet: npm run build'); process.exit(2); }

const cashier = await openCashier(500);
let doorSilent = part !== 'downstairs';
const doorman = { name: 'doorman', configurePreviewServer: (s) => { s.middlewares.use('/api/auth/me', (_, res, next) => { if (!doorSilent) { next(); return; } res.setHeader('Content-Type', 'application/json'); res.end('{}'); }); } };
const server = await preview({ plugins: [cashier.plugin, doorman], preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`, wrong = [];
const browser = await openBrowser(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebGPU'] : []);
const send = await talkTo((await browser.tabs())[0], (m) => {
  if (m.method === 'Runtime.exceptionThrown') wrong.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') wrong.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Network.responseReceived' && m.params.response.url.startsWith(url) && m.params.response.status >= 400) wrong.push(`${m.params.response.status} ${m.params.response.url}`);
});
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
  await browser.close(send);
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
const drawOneIn = (many) => ask(`(() => { const post = g.post; delete post.render; if (${many} === 1) return true; const draw = post.render; let n = 0; post.render = function (...how) { if (n++ % ${many} === 0) draw.apply(this, how); }; return true; })()`);
const longStep = async (...of) => {
  if (soft) await drawOneIn(5);
  try { return await step(...of); } finally { if (soft) await drawOneIn(1); }
};
const stand = (x, z, yaw) => ask(`(g.player.standAt(${x}, ${z}, ${yaw}), g.view.yaw = ${yaw} + Math.PI, true)`);
const nothing = async () => {};
const HOW = "JSON.stringify({ state: g?.state.current, walk: Boolean(g?.walk), level: g?.level, name: document.querySelector('.arrival-field')?.value, focus: document.activeElement?.className || document.activeElement?.tagName, mouse: Boolean(document.pointerLockElement), at: g && [g.player.x, g.player.z].map((n) => Math.round(n * 10) / 10), frame: g?.engine.time })";

const arrive = async () => {
  await step('E pressed before the name plate shows opens nothing, and the cursor is in the plate once it does', () => press('KeyE'), "g.state.current === 'title' && document.querySelector('.arrival-note').textContent.includes('Write your name') && document.activeElement.className === 'arrival-field'");
  await step('a name is typed without the keys doing anything', async () => { for (const c of 'EDNA') await press(`Key${c}`); await press('Enter'); }, "g.state.current === 'title' && document.querySelector('.arrival-field').value === 'edna'");
  const was = await ask('g.player.character.name');
  await step('another guest is chosen', () => press('ArrowRight'), `g.player.character.name !== ${JSON.stringify(was)}`);
  return longStep('E opens the door and walks in', () => press('KeyE'), "g.state.current === 'room' && !g.walk", 30);
};

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
if (soft) await send('Emulation.setDeviceMetricsOverride', { width: 384, height: 216, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('DOMContentLoaded', () => { const late = document.createElement('style'); late.textContent = '.arrival.on { transition-delay: 1.5s }'; document.head.append(late); })" });
let from;
const doors = await step('the house loads and shows its door', () => send('Page.navigate', { url }), "g.state.current === 'title' && !document.querySelector('#loading:not(.gone)')", LOAD / PATIENCE);
if (doors) await step('the door can be opened as soon as it shows', nothing, 'g.open', 1);
if (doors) await step('the picture keeps moving while the loading screen fades', nothing, `g.loaded.still < ${soft ? 3000 : 500}`);
if (doors && doorSilent) {
  const shut = "g.state.current === 'title' && !g.walk && document.querySelector('.arrival').classList.contains('locked') && document.querySelector('.arrival-field').disabled";
  await step('while the server does not say who they are, E opens nothing', async () => { await press('KeyE'); await sleep(1000); }, shut);
  doorSilent = false;
  await step('the page asks again by itself, and the plate takes a name once there is an answer', nothing, "!document.querySelector('.arrival-field').disabled", 20);
}
if (doors && await arrive()) {
  await longStep('the cinema is finished behind them and the stairs open', nothing, 'g.finished', LOAD / PATIENCE);
  await step('the hall is what is there', nothing, "g.level === 'hall' && Number.isFinite(g.player.x) && Number.isFinite(g.player.z)");
  if (part !== 'upstairs') {
    await stand(1, 1.5, Math.PI); from = await ask('g.player.z');
    await step('W walks the way they look', () => key('KeyW', true), `Math.abs(g.player.z - ${from}) > 0.5`);
    await step('and something stops them in the end', nothing, `((was) => { const now = { z: g.player.z, time: g.engine.time }; if (!was || Math.abs(now.z - was.z) >= 0.05) { window.stood = now; return false; } return now.time - was.time > 0.5; })(window.stood) && Math.abs(g.player.x) < 6 && Math.abs(g.player.z) < 6`);
    await key('KeyW', false);
    await stand(1, 1.5, Math.PI);
    await step('Space jumps', () => press('Space'), 'g.player.aloft');
    await step('and lands', nothing, '!g.player.aloft');
    await stand(2.55, -2.6, Math.PI);
    await step('E at the bar opens its list', () => press('KeyE'), 'g.pastimes.still');
    await step('Space leaves it, without a jump', () => press('Space'), '!g.pastimes.busy && !g.player.aloft');
    await step('E opens it again', () => press('KeyE'), 'g.pastimes.still');
    await longStep('E again orders a drink, and it is served', () => press('KeyE'), "g.player.hold?.what === 'glass'", 25);
    await step('R drinks from it', () => press('KeyR'), 'g.player.hold.left < 1');
    await step('X puts it down', () => press('KeyX'), 'g.player.hold === null');
    await step('a stool at the bar', () => ask('(() => { const s = g.hall.seats.reduce((a, b) => (Math.hypot(b.x - 1.75, b.z + 2.7) < Math.hypot(a.x - 1.75, a.z + 2.7) ? b : a)); g.player.sitOn(s); return true; })()'), 'g.player.seat && g.player.seat.x < 2');
    await step('E orders from the stool too', () => press('KeyE'), 'g.pastimes.still && g.player.seat');
    await step('Space leaves the list and keeps the stool', () => press('Space'), '!g.pastimes.busy && g.player.seat');
    await step('Space again stands up', () => press('Space'), '!g.player.seat');
    await step('E sits down at the blackjack table', async () => { await ask('(() => { const s = g.hall.seats.reduce((a, b) => (Math.hypot(b.x + 1.8, b.z + 9.7) < Math.hypot(a.x + 1.8, a.z + 9.7) ? b : a)), yaw = Math.atan2(s.x - s.stand.x, s.z - s.stand.z); g.player.standAt(s.stand.x, s.stand.z, yaw); g.view.yaw = yaw + Math.PI; return true; })()'); await press('KeyE'); }, 'g.pastimes.atCards && !g.player.underWay');
    await step('nobody plays without a name', nothing, "g.pastimes.jack.view.placard.said.includes('Sign in to play') && g.pastimes.jack.table.hand === 0");
    await step('signed in, they are asked for their age', () => ask(`(void g.purse.opens({ id: '${cashier.who}' }), true)`), "g.pastimes.jack.view.placard.said.includes('Are you 18 or older?')");
    await step('E says yes, and the cashier counts their coins', () => press('KeyE'), 'g.purse.coins === 500 && g.pastimes.jack.table.sides.some((s) => s?.chips === 500) && !g.pastimes.jack.view.settling');
    await step('E puts their chips on the ring and the cards come out', () => press('KeyE'), 'g.pastimes.jack.table.house.length >= 2 && g.pastimes.jack.table.sides.some((s) => s?.bet === 1) && !g.pastimes.jack.view.settling');
    await step('Space gets up from the cards', () => press('Space'), 'g.player.seat === null && !g.player.underWay && !g.pastimes.busy');
    await step('E sits down at the roulette table', async () => { await ask('(() => { const s = g.hall.seats.reduce((a, b) => (Math.hypot(b.x - 1.68, b.z + 9.84) < Math.hypot(a.x - 1.68, a.z + 9.84) ? b : a)); g.player.standAt(s.stand.x, s.stand.z, 0); g.view.yaw = Math.PI; return true; })()'); await press('KeyE'); }, 'g.pastimes.atCards && !g.player.underWay && g.pastimes.roulette.wheel.sides[0] !== null');
    await step('E puts a chip on red and R turns the wheel', async () => { while (!(await ask('!g.pastimes.roulette.wheel.rolling && g.pastimes.roulette.coins.left > 10'))) await sleep(200); await press('KeyE'); await press('KeyR'); }, 'g.pastimes.roulette.wheel.rolling && g.pastimes.roulette.wheel.sides.some((s) => s && s.bets.length)', 60);
    await longStep('the ball falls and the board beside the wheel keeps the number', () => {}, 'g.pastimes.roulette.wheel.last.length >= 1 && !g.pastimes.roulette.wheel.rolling', 90);
    await step('Space gets up from it', () => press('Space'), 'g.player.seat === null && !g.player.underWay && !g.pastimes.busy');
    await step('E sits down at the slot machine', async () => { await ask('(() => { const s = g.hall.seats.reduce((a, b) => (Math.hypot(b.x + 0.45, b.z + 6) < Math.hypot(a.x + 0.45, a.z + 6) ? b : a)), yaw = Math.atan2(s.x - s.stand.x, s.z - s.stand.z); g.player.standAt(s.stand.x, s.stand.z, yaw); g.view.yaw = yaw + Math.PI; return true; })()'); await press('KeyE'); }, 'g.pastimes.atCards && !g.player.underWay && g.pastimes.bandits[0].machine.sides[0] !== null');
    await step('E pulls the lever for one coin', () => press('KeyE'), 'g.pastimes.bandits[0].machine.pull === 1 && g.pastimes.bandits[0].machine.sides[0]?.bet === 1');
    await step('Space gets up from the machine, also after V', async () => { await press('KeyV'); await press('Space'); }, 'g.player.seat === null && !g.player.underWay && !g.pastimes.busy');
    await step('E sits down at the slot machine on the other side of the door', async () => { await ask('(() => { const s = g.pastimes.bandits[1].seat, yaw = Math.atan2(s.x - s.stand.x, s.z - s.stand.z); g.player.standAt(s.stand.x, s.stand.z, yaw); g.view.yaw = yaw + Math.PI; return true; })()'); await press('KeyE'); }, 'g.pastimes.atCards && !g.player.underWay && g.pastimes.bandits[1].machine.sides[0] !== null');
    await step('E pulls its own lever', () => press('KeyE'), 'g.pastimes.bandits[1].machine.pull === 1 && g.pastimes.bandits[0].machine.pull === 1');
    await step('Space gets up from it too', () => press('Space'), 'g.player.seat === null && !g.player.underWay && !g.pastimes.busy');
    await step('Space puts the telephone down, whatever line is lit', async () => { await ask("(g.use('phone'), true)"); await press('Space'); }, "g.using === null && g.state.current === 'room'");
    await stand(-3.55, -10.3, -Math.PI / 2);
    await step('E feeds the goldfish', () => press('KeyE'), 'g.pastimes.feeding.appetite.full > 0 && g.pastimes.feeding.free', 20);
    await stand(3.5, -7, Math.PI);
    await step('E steps up to the dartboard', () => press('KeyE'), 'g.pastimes.darts.view.aim !== null && !g.player.underWay', 20);
    await step('E held and let go throws a dart into the board', () => press('KeyE'), 'g.pastimes.darts.match.darts.length === 1 && !g.pastimes.darts.view.busy', 20);
    await step('Space leaves the line', () => press('Space'), '!g.pastimes.busy');
    await step('E sits down at the chess table', async () => { await ask('(() => { const s = g.hall.seats.reduce((a, b) => (Math.hypot(b.x + 2.24, b.z + 5.53) < Math.hypot(a.x + 2.24, a.z + 5.53) ? b : a)), yaw = Math.atan2(s.x - s.stand.x, s.z - s.stand.z); g.player.standAt(s.stand.x, s.stand.z, yaw); g.view.yaw = yaw + Math.PI; return true; })()'); await press('KeyE'); }, 'g.pastimes.chess.playing && !g.player.underWay && g.pastimes.chess.match.sides.some((s) => s)');
    await step('the keys move a pawn, and the house answers', async () => { for (const k of ['KeyW', 'KeyE', 'KeyW', 'KeyW', 'KeyE']) await press(k); }, 'g.pastimes.chess.match.moves.length === 2 && !g.pastimes.chess.view.moving', 30);
    await step('Escape opens the menu over the game of chess, with the row of keys below it', () => press('Escape'), "g.state.current === 'paused' && g.pastimes.chess.playing && g.pastimes.chess.there && getComputedStyle(document.querySelector('.bar')).visibility === 'visible'");
    await step('and Escape goes back to the same game', () => press('Escape'), "g.state.current === 'room' && g.pastimes.chess.there && g.pastimes.chess.match.moves.length === 2 && !document.pointerLockElement");
    await step('which goes on', async () => { for (const k of ['KeyS', 'KeyS', 'KeyA', 'KeyE', 'KeyW', 'KeyW', 'KeyE']) await press(k); }, 'g.pastimes.chess.match.moves.length === 4 && !g.pastimes.chess.view.moving', 30);
    await step('Space gets up from it', () => press('Space'), 'g.player.seat === null && !g.player.underWay && !g.pastimes.busy');
    await stand(0, 3.4, 0);
    await longStep('E at the front door walks them out to the street', () => press('KeyE'), "g.state.current === 'title' && !g.walk && g.player.z > 4.5", 30);
    if (part === 'all') await longStep('and E there takes them in again', () => press('KeyE'), "g.state.current === 'room' && !g.walk", 30);
  }
  if (part !== 'downstairs') {
    await stand(4, -0.2, 0);
    await longStep('W takes them up the first stairs', () => key('KeyW', true), "g.level === 'stairs' && g.player.z > 3.55", 30);
    await longStep('and, turning on the landing, up to the cinema', () => ask('(g.view.yaw = Math.PI / 2, true)'), "g.level === 'cinema'", 30);
    await key('KeyW', false);
    await ask("(g.player.hold = { what: 'glass', which: 0, left: 0.8, sip: null, toast: null }, true)"); await stand(0, -0.05, Math.PI);
    await step('E puts a drink on the table before the screen', () => press('KeyE'), 'g.player.hold === null');
    await step('E there again shows what lies on it', () => press('KeyE'), 'g.pastimes.still');
    await step('and E takes the same drink back', () => press('KeyE'), "g.player.hold?.what === 'glass' && g.player.hold.left === 0.8");
    await ask('(g.player.hold = null, true)');
    await step('E sits down in the chair before them', async () => { await ask('(() => { const s = g.player.seats[0], yaw = s.yaw; g.player.standAt(s.x + Math.sin(yaw) * 0.95, s.z + Math.cos(yaw) * 0.95, yaw + Math.PI); g.view.yaw = yaw; return true; })()'); await press('KeyE'); }, 'g.player.seat === g.player.seats[0] && !g.player.underWay');
    await step('Space gets up', () => press('Space'), 'g.player.seat === null && !g.player.underWay');
    await step('E at the gramophone turns its channels', async () => { await ask('(g.toGramophone(), true)'); await press('KeyE'); }, 'g.tuning');
    await step('it is let go of when something comes on the big screen', () => ask('(g.share.watch(new MediaStream()), true)'), 'g.share.active && !g.tuning');
    await step('and cannot be turned while that is on', () => press('KeyE'), 'g.share.active && !g.tuning');
    await step('it can be turned again once the big screen is free', async () => { await ask('(g.share.stop(), g.toGramophone(), true)'); await press('KeyE'); }, '!g.share.active && g.tuning');
    await step('N there turns it off', () => press('KeyN'), 'g.tuning && !g.music');
    await step('turning the channel turns it on again', () => press('ArrowRight'), 'g.tuning && g.music');
    await step('Space lets go of it', () => press('Space'), '!g.tuning');
    await step('T opens sharing', () => press('KeyT'), 'g.shareBox.open');
    await step('Escape shuts it again', () => press('Escape'), "!g.shareBox.open && g.state.current === 'room'");
    await step('Escape opens the menu', () => press('Escape'), "g.state.current === 'paused'");
    await step('the feedback form opens over the menu, ready to write in', () => ask('(g.feedbackBox.show(), true)'), "g.feedbackBox.open && document.activeElement.classList.contains('feedback-words')");
    await step('and the keys write there instead of playing', async () => { for (const c of 'EWT') await press(`Key${c}`); }, "document.activeElement.value === 'ewt' && g.state.current === 'paused' && !g.shareBox.open");
    await step('Escape shuts the form and leaves the menu', () => press('Escape'), "!g.feedbackBox.open && g.state.current === 'paused'");
    await step('and Escape goes back to the room', () => press('Escape'), "g.state.current === 'room'");
  }
  await step('every guest is still in one piece', nothing, 'g.players.every((p) => [p.x, p.z, p.floor, p.yaw].every(Number.isFinite))');
}
await sleep(500);
await finish();
