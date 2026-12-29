import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error
import relay from '../api/turn.mjs';

const HOME = { origin: 'https://club.test', host: 'club.test' };
interface Said { code: number; data: Record<string, unknown> | null; headers: Record<string, string> }
type Handler = (req: unknown, res: unknown) => unknown;
async function serve(handler: Handler, req: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<Said> {
  const out: Said = { code: 0, data: null, headers: {} };
  const res = { setHeader: (k: string, v: string) => { out.headers[k] = v; }, status: (n: number) => { out.code = n; return res; }, json: (d: Record<string, unknown>) => { out.data = d; }, end: () => {} };
  await handler({ method: 'POST', headers: HOME, ...req }, res);
  return out;
}
let asked: [string, RequestInit][], answer: () => Promise<Response>;
beforeEach(() => {
  asked = [];
  answer = async () => Response.json({ iceServers: [{ urls: ['turn:relay.test'] }], secret: 'not for the page' });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => { asked.push([url, init]); return answer(); });
  vi.stubEnv('TURN_KEY_ID', 'key/1'); vi.stubEnv('TURN_KEY_API_TOKEN', 'token');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe.each([['relay passes', relay]] as [string, Handler][])('the door for %s', (_name, handler) => {
  it('opens to pages of this site alone', async () => {
    for (const headers of [{ host: 'club.test' }, { ...HOME, origin: 'https://evil.test' }, { ...HOME, origin: 'https://club.test.evil.test' }, { ...HOME, origin: 'nonsense' }, { origin: 'https://club.test' }]) expect((await serve(handler, { headers: headers as Record<string, string> })).code).toBe(403);
    expect((await serve(handler, { method: 'GET' })).code).toBe(405);
    expect(asked).toEqual([]);
  });
  it('shuts for a minute to a network that asks again and again, and for nobody else', async () => {
    const from = (address: string): Promise<Said> => serve(handler, { headers: { ...HOME, 'x-forwarded-for': address } });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const codes: number[] = [];
      for (let i = 0; i < 61; i++) codes.push((await from(`2001:db8:1:2::${i + 1}`)).code);
      expect(codes[0]).toBeLessThan(300); expect(codes.at(-1)).toBe(429);
      const shut = await from('2001:db8:1:2::1'), spent = asked.length;
      expect(shut.headers['Retry-After']).toBe('60'); expect(asked).toHaveLength(spent);
      expect((await from('2001:db8:1:3::1')).code).toBeLessThan(300);
      vi.setSystemTime(Date.now() + 60_000); expect((await from('2001:db8:1:2::1')).code).toBeLessThan(300);
    } finally { vi.useRealTimers(); }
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
