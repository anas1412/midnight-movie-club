import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { tableIn } from '../server/plays.js';

const FAKES = `${process.cwd()}/tests/fake-worker.ts`, KEY = 'only for this evening', WHO = 'google:1';
const bodyOf = async (req) => { let all = ''; for await (const part of req) all += part; return all ? JSON.parse(all) : null; };

export async function openCashier(coins) {
  const house = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, plugins: [{ name: 'worker', enforce: 'pre', resolveId: (id) => (id === 'cloudflare:workers' ? FAKES : null) }] });
  const [{ default: worker }, { Tables }, { FakeD1, FakeStorage, only }] = await Promise.all(['/server/coins.js', '/server/tables.js', '/tests/fake-worker.ts'].map((file) => house.ssrLoadModule(file)));
  const d1 = new FakeD1(readFileSync('server/coins.sql', 'utf8')), rooms = new Map(), env = { COINS: d1, COINS_SECRET: KEY, BROKER: only({ isPublic: async () => true }) };
  env.TABLES = { idFromName: (name) => name, get: (name) => { if (!rooms.has(name)) rooms.set(name, new Tables({ storage: new FakeStorage() }, env)); return { play: (asked) => rooms.get(name).play(asked) }; } };
  d1.db.exec(`INSERT INTO purses (door, coins, seen, day, today) VALUES ('${WHO}', ${coins}, 0, 0, 0)`);
  const answers = async (req, res) => {
    const body = await bodyOf(req), path = !body ? '/look' : body.game ? '/table' : '/stay';
    const answer = await worker.fetch(new Request(`http://cashier${path}`, { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ ...body, ...(body?.game && { room: tableIn(body, WHO) }), who: WHO }) }), env);
    res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ...(await answer.json()), who: WHO }));
  };
  return { who: WHO, close: () => house.close(), plugin: { name: 'cashier', configurePreviewServer: (server) => { server.middlewares.use('/api/coins', (req, res) => { answers(req, res).catch((e) => { res.statusCode = 500; res.end(e.message); }); }); } } };
}
