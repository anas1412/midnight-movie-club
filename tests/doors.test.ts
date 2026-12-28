import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error
import relay from '../api/turn.mjs';
// @ts-expect-error
import visit from '../api/visit.mjs';

const HOME = { origin: 'https://club.test', host: 'club.test' };
interface Said { code: number; data: Record<string, unknown> | null; headers: Record<string, string> }
type Handler = (req: unknown, res: unknown) => unknown;
async function serve(handler: Handler, req: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<Said> {
  const out: Said = { code: 0, data: null, headers: {} };
  const res = { setHeader: (k: string, v: string) => { out.headers[k] = v; }, status: (n: number) => { out.code = n; return res; }, json: (d: Record<string, unknown>) => { out.data = d; }, end: () => {} };
  await handler({ method: 'POST', headers: HOME, ...req }, res);
  return out;
}
let asked: [string, RequestInit][], answer: () => Promise<Response>, lines: string[];
beforeEach(() => {
  asked = []; lines = [];
  answer = async () => Response.json({ iceServers: [{ urls: ['turn:relay.test'] }], secret: 'not for the page' });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => { asked.push([url, init]); return answer(); });
  vi.stubEnv('TURN_KEY_ID', 'key/1'); vi.stubEnv('TURN_KEY_API_TOKEN', 'token'); vi.stubEnv('VISITOR_SALT', 'salt');
  vi.spyOn(console, 'log').mockImplementation((s: string) => { lines.push(s); });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe.each([['relay passes', relay], ['visits', visit]] as [string, Handler][])('the door for %s', (_name, handler) => {
  it('opens to pages of this site alone', async () => {
    for (const headers of [{ host: 'club.test' }, { ...HOME, origin: 'https://evil.test' }, { ...HOME, origin: 'https://club.test.evil.test' }, { ...HOME, origin: 'nonsense' }, { origin: 'https://club.test' }]) expect((await serve(handler, { headers: headers as Record<string, string> })).code).toBe(403);
    expect((await serve(handler, { method: 'GET' })).code).toBe(405);
    expect(asked).toEqual([]); expect(lines).toEqual([]);
  });
  it('is never answered from a cache', async () => { expect((await serve(handler)).headers['Cache-Control']).toBe('no-store'); });
});

describe('a relay pass', () => {
  it('lasts six hours, and carries nothing but the pass', async () => {
    const res = await serve(relay);
    expect(res).toMatchObject({ code: 200, data: { iceServers: [{ urls: ['turn:relay.test'] }], ttl: 21600 } });
    expect(JSON.stringify(res.data)).not.toContain('not for the page');
    const [[url, init]] = asked;
    expect(url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/key%2F1/credentials/generate-ice-servers');
    expect(init).toMatchObject({ method: 'POST', body: '{"ttl":21600}', headers: { Authorization: 'Bearer token' } });
  });
  it('is not asked for without a key, and a refusal or a dead line is told apart from one', async () => {
    answer = async () => new Response('no'.repeat(500), { status: 401 });
    const refused = await serve(relay);
    expect(refused).toMatchObject({ code: 502, data: { error: 'relay refused: 401' } }); expect((refused.data!.why as string).length).toBe(200);
    answer = async () => { throw new Error('down'); };
    expect(await serve(relay)).toMatchObject({ code: 502, data: { error: 'relay unreachable' } });
    vi.stubEnv('TURN_KEY_API_TOKEN', ''); asked = [];
    expect((await serve(relay)).code).toBe(503); expect(asked).toEqual([]);
  });
});

describe('a visit', () => {
  const who = { ...HOME, 'x-forwarded-for': '9.9.9.9, 1.1.1.1', 'user-agent': 'Firefox' };
  const note = async (body: unknown, headers = who): Promise<number> => (await serve(visit, { headers, body })).code;
  it('is noted once, without anybody\'s address or browser', async () => {
    expect(await note({ event: 'join', room: 'ABC234', host: true })).toBe(204);
    expect(await note('{"event":"leave","room":"ABC234"}')).toBe(204);
    const [a, b] = lines.map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(a).toMatchObject({ mmc: 'visit', event: 'join', room: 'ABC234', host: true }); expect(b).toMatchObject({ event: 'leave', host: false });
    expect(a.visitor).toMatch(/^[0-9a-f]{16}$/); expect(b.visitor).toBe(a.visitor);
    expect(lines.join()).not.toMatch(/9\.9\.9|Firefox/);
  });
  it('tells visitors apart by where they are and what they use, whatever relays they came through', async () => {
    for (const h of [who, { ...who, 'x-forwarded-for': '9.9.9.9' }, { ...who, 'x-forwarded-for': '9.9.9.8' }, { ...who, 'user-agent': 'Chrome' }]) await note({ event: 'join', room: 'ABC234' }, h);
    const [a, same, elsewhere, other] = lines.map((l) => (JSON.parse(l) as { visitor: string }).visitor);
    expect(same).toBe(a); expect(new Set([a, elsewhere, other]).size).toBe(3);
  });
  it('is not noted when it makes no sense, or cannot be kept nameless', async () => {
    for (const body of [null, 'nonsense', {}, { event: 'dance', room: 'ABC234' }, { event: 'join', room: 'ABC23' }, { event: 'join', room: 'ABC2345' }, { event: 'join', room: 'abc234' }, { event: 'join', room: 'ABC\n34' }, { event: 'join', room: 7 }]) expect(await note(body)).toBe(400);
    vi.stubEnv('VISITOR_SALT', '');
    expect(await note({ event: 'join', room: 'ABC234' })).toBe(503); expect(lines).toEqual([]);
  });
});
