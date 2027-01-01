import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as createPage } from 'vite';
import { WebSocketServer } from 'ws';
import { openBrowser, sleep, talkTo } from './browser.mjs';

const holders = new Map(), broker = createServer((_, res) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.end(randomUUID()); });
new WebSocketServer({ server: broker }).on('connection', (ws, request) => {
  const id = new URL(request.url, 'http://broker').searchParams.get('id'), say = (m) => ws.send(JSON.stringify(m));
  if (holders.has(id)) { say({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); ws.close(); return; }
  holders.set(id, ws); say({ type: 'OPEN' });
  ws.on('close', () => { if (holders.get(id) === ws) holders.delete(id); });
  ws.on('message', (data) => {
    const m = JSON.parse(data), there = holders.get(m.dst);
    if (m.type === 'HEARTBEAT' || !m.dst) return;
    if (there) there.send(JSON.stringify({ ...m, src: id })); else if (m.type === 'OFFER') say({ type: 'EXPIRE', src: m.dst, dst: id });
  });
});
await new Promise((r) => broker.listen(0, '127.0.0.1', r));
process.env.VITE_PEER_SERVER = `http://127.0.0.1:${broker.address().port}/`;

const site = await createPage({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await site.listen();
const home = `http://127.0.0.1:${site.httpServer.address().port}/tests/net-harness.html`;
const browser = await openBrowser(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-features=WebRtcHideLocalIpsWithMdns']);
const main = await talkTo(await browser.whole());

const people = [], wrong = [];
let failed = 0;
const finish = async (late = false) => {
  if (late) { failed++; console.log('FAIL it took far too long'); }
  if (wrong.length) { failed++; console.log(`FAIL something went wrong in between:\n     ${wrong.join('\n     ')}`); }
  console.log(failed ? `${failed} of the steps failed` : 'Everybody saw and heard each other');
  await browser.close(main);
  process.exit(failed ? 1 : 0);
};
setTimeout(() => void finish(true), 180_000);

async function guest(name, want) {
  const { browserContextId } = await main('Target.createBrowserContext');
  const { targetId } = await main('Target.createTarget', { url: `${home}?want=${want}&name=${name}`, browserContextId, newWindow: true });
  const send = await talkTo((await browser.tabs()).find((t) => t.id === targetId), (m) => {
    if (m.method === 'Runtime.exceptionThrown') wrong.push(`${name}: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
  });
  await send('Runtime.enable');
  const ask = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'failed');
    return r.result.value;
  };
  const person = { name, want, ask, gone: false, close: async () => { person.gone = true; await main('Target.closeTarget', { targetId }); } };
  people.push(person);
  return person;
}
const step = async (what, act, wanted, seconds = 20) => {
  const from = Date.now();
  let why = '', ok = false;
  try {
    await act();
    while (!ok && Date.now() - from < seconds * 1000) { ok = Boolean(await wanted()); if (!ok) await sleep(100); }
  } catch (e) { why = e.message; }
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)${why && `\n     ${why.split('\n')[0]}`}`);
  if (!ok) for (const p of people) if (!p.gone) console.log(`     ${p.name}: ${await p.ask('JSON.stringify({ ...net.status(), picture: net.picture(), log: net.log.slice(-12) })').catch((e) => e.message)}`);
  return ok;
};
const nothing = async () => {};
const all = async (who, test) => (await Promise.all(who.map(test))).every(Boolean);
const sees = async (p) => {
  const before = await p.ask('net.picture()');
  if (!before.on || before.own || before.colours < 2) return false;
  await sleep(300);
  return (await p.ask('net.picture()')).at > before.at;
};
const screens = (who) => Promise.all(who.map((p) => p.ask('net.picture().screens')));
const seesAnew = (who, before) => all(who, async (p) => (await p.ask('net.picture()')).screens > before[who.indexOf(p)] && sees(p));
const hears = (p, who) => p.ask(`net.level(${who.want}) > 0`);
const dark = (p) => p.ask('!net.picture().on');

const [host, sharer, watcher] = [await guest('Host', 0), await guest('Sharer', 1), await guest('Watcher', 2)];
let code = '';
const met = await step('three browsers meet in one room', async () => {
  await all([host, sharer, watcher], async (p) => { while (!(await p.ask('Boolean(window.net)').catch(() => false))) await sleep(100); await p.ask('net.listen()'); return true; });
  code = await host.ask('net.host()');
  await sharer.ask(`net.join('${code}')`);
  while (!(await host.ask('net.status().roster.includes(1)'))) await sleep(50);
  await watcher.ask(`net.join('${code}')`);
}, () => all([host, sharer, watcher], (p) => p.ask('net.status().roster.join() === "0,1,2"')));
if (met) {
  await step('a voice line runs to every guest before anybody speaks', nothing, () => all([host, watcher], (p) => p.ask(`net.hasLine(${sharer.want})`)));
  await step('nobody hears a guest whose microphone is off', () => sleep(1500), async () => !(await hears(host, sharer)) && !(await hears(watcher, sharer)));
  await step('a guest who turns the microphone on in the middle of it is heard by the host and by the other guest', async () => { if (await sharer.ask('net.talk()') !== 'on') throw new Error('the microphone did not come on'); }, () => all([host, watcher], (p) => hears(p, sharer)));
  await step('a screen a guest shares moves on the host\'s screen and on the other guest\'s', async () => { const said = await sharer.ask('net.showScreen()'); if (said !== 'shared') throw new Error(JSON.stringify(said)); }, () => all([host, watcher], sees));
  let before = await screens([host, watcher]);
  await step('the host makes a new code, and nobody leaves, goes dark or goes silent', async () => { if (!(await host.ask('net.session.newCode()'))) throw new Error('there was no new code'); await sleep(3000); },
    async () => String(await screens([host, watcher])) === String(before) && await all([host, watcher], async (p) => await sees(p) && hears(p, sharer)) && all([host, sharer, watcher], async (p) => (await p.ask('net.status()')).roster.join() === '0,1,2' && (await p.ask('net.status().code')) !== code));
  const late = await guest('Late', 3);
  await step('somebody with the old code stays outside', async () => { while (!(await late.ask('Boolean(window.net)').catch(() => false))) await sleep(100); await late.ask(`net.join('${code}')`); }, () => late.ask("net.log.some((l) => l.includes('closed That invite no longer works'))"));
  await late.close();
  await step('it comes back by itself after the sharer\'s connection drops', async () => { if (!(await sharer.ask('net.dropHostLink()'))) throw new Error('there was no connection to drop'); }, () => seesAnew([host, watcher], before), 40);
  await step('and the sharer is still heard', nothing, () => all([host, watcher], (p) => hears(p, sharer)));
  before = await screens([watcher]);
  await sleep(3000);
  for (const p of [sharer, watcher]) await p.ask('net.forget()');
  await step('the host closes the page and the one whose connection never dropped takes the room over', () => host.close(), () => all([sharer, watcher], (p) => p.ask('net.status().host === 2 && net.status().roster.join() === "1,2"')), 40);
  await step('the two who stayed never lost sight of each other', () => sleep(1500), () => all([[sharer, 2], [watcher, 1]], async ([p, other]) => { const { gap, rosters } = await p.ask('net.since()'); if (gap[other] >= 1000 || rosters.some((r) => !r.includes(other))) throw new Error(`${p.name}: ${JSON.stringify({ gap, rosters })}`); return true; }));
  await step('the screen is still there for the one who stayed', nothing, () => seesAnew([watcher], before), 40);
  await step('and so is the voice', nothing, () => hears(watcher, sharer));
  await step('a screen no longer shared goes dark', () => sharer.ask('net.hideScreen()'), () => dark(watcher));
}
await finish();
