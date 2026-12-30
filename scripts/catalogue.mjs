import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { openBrowser, sleep, talkTo } from './browser.mjs';

const SHELF = 'public/catalogue', wanted = process.argv.slice(2);
const site = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await site.listen();
const browser = await openBrowser(process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []);
const send = await talkTo((await browser.tabs())[0], (m) => { if (m.method === 'Runtime.exceptionThrown') console.log(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); });
await send('Runtime.enable');
const ask = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'failed');
  return r.result.value;
};
await send('Page.navigate', { url: `http://127.0.0.1:${site.httpServer.address().port}/scripts/catalogue.html` });
let jobs;
for (let k = 0; k < 600 && !jobs; k++) { jobs = await ask('window.jobs').catch(() => null); await sleep(200); }
if (!jobs) throw new Error('The studio did not open');
mkdirSync(SHELF, { recursive: true });
for (const old of readdirSync(SHELF)) if (!jobs.includes(old.replace(/\.webp$/, ''))) rmSync(`${SHELF}/${old}`);
for (const name of jobs.filter((n) => !wanted.length || wanted.some((w) => n.includes(w)))) {
  const picture = await ask(`window.shoot(${JSON.stringify(name)})`);
  writeFileSync(`${SHELF}/${name}.webp`, Buffer.from(picture.split(',')[1], 'base64'));
  console.log(name);
}
await browser.close(send);
await site.close();
process.exit(0);
