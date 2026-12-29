import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSERS = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openBrowser(flags = []) {
  const path = BROWSERS.find((p) => p && existsSync(p));
  if (!path) { console.error('No Chrome or Edge found. Set BROWSER_PATH to one'); process.exit(2); }
  const profile = mkdtempSync(join(tmpdir(), 'playtest-'));
  const browser = spawn(path, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1280,720', '--no-first-run', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    ...flags, ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const devtools = await new Promise((resolve, reject) => {
    let said = '';
    browser.stderr.on('data', (d) => { said += d; const m = /ws:\/\/[^/]+/.exec(said); if (m) resolve(m[0].replace('ws', 'http')); });
    browser.on('exit', () => reject(new Error(`The browser did not start: ${said}`)));
  });
  const tabs = async () => (await (await fetch(`${devtools}/json`)).json()).filter((t) => t.type === 'page');
  const whole = async () => (await fetch(`${devtools}/json/version`)).json();
  const close = async (send) => {
    const over = new Promise((r) => browser.on('exit', r));
    void send('Browser.close').catch(() => {});
    await Promise.race([over, sleep(5000)]);
    browser.kill();
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  };
  return { tabs, whole, close };
}

export async function talkTo(tab, hear = () => {}) {
  const line = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((r) => { line.onopen = r; });
  let id = 0;
  line.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    hear(m);
    waiting.get(m.id)?.(m); waiting.delete(m.id);
  };
  return (method, params = {}) => new Promise((resolve, reject) => { waiting.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result))); line.send(JSON.stringify({ id, method, params })); });
}
