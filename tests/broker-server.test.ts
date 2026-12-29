import live from '../server/wrangler.jsonc?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket, FakeSockets, only } from './fake-worker';

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server, Broker } = await import('../server/worker.js');

const HOME = 'https://club.test', ROOM = 'midnight-movie-club-ABC234';
interface BrokerLike { fetch(r: Request): Promise<unknown>; webSocketMessage(ws: FakeSocket, data: unknown): Promise<void>; webSocketClose(ws: FakeSocket, code: number, why: string): Promise<void>; alarm(): Promise<void> }
let ctx: FakeSockets, broker: BrokerLike, env: Record<string, unknown>, pairs: FakeSocket[], said: string[];
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 10), toFake: ['Date'] });
  pairs = []; said = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('WebSocketPair', class { 0 = new FakeSocket(); 1 = new FakeSocket(); constructor() { pairs.push(this[1]); } });
  vi.stubGlobal('WebSocketRequestResponsePair', class { constructor(public ask: string, public answer: string) {} });
  vi.stubGlobal('Response', class extends Response { constructor(body?: BodyInit | null, init?: ResponseInit) { super(body, init?.status === 101 ? { status: 200 } : init); } });
  vi.spyOn(console, 'log').mockImplementation((line: string) => { said.push(line); });
  ctx = new FakeSockets(); broker = new Broker(ctx, {});
  env = { ALLOWED_ORIGINS: HOME, BROKER: only({ fetch: async () => new Response('through') }) };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const join = async (id: string, token = `of ${id}`, key = 'peerjs'): Promise<FakeSocket> => { await broker.fetch(new Request(`https://b.test/peerjs?${new URLSearchParams({ id, token, key })}`)); return pairs.at(-1)!; };
const send = (ws: FakeSocket, m: unknown): Promise<void> => broker.webSocketMessage(ws, typeof m === 'string' ? m : JSON.stringify(m));
const heard = (ws: FakeSocket): string[] => ws.sent.map((m) => m.type);
const call = (method: string, path: string, headers: Record<string, string> = { Origin: HOME }): Promise<Response> => server.fetch(new Request(`https://b.test${path}`, { method, headers }), env);

describe('the broker as it goes live', () => {
  it('lets in the game from each of its addresses, and from no other', async () => {
    env.ALLOWED_ORIGINS = JSON.parse(live).vars.ALLOWED_ORIGINS;
    for (const origin of ['https://www.midnightmovie.club', 'https://midnightmovie.club', 'https://midnight-movie-club.vercel.app']) expect((await call('GET', '/health', { Origin: origin })).status, origin).toBe(200);
    expect((await call('GET', '/health', { Origin: 'https://evil.test' })).status).toBe(403);
  });
});

describe('the names the broker keeps', () => {
  it('are given to whoever asks first, and held from everybody else', async () => {
    const host = await join(ROOM), thief = await join(ROOM, 'another');
    expect(heard(host)).toEqual(['OPEN']);
    expect(heard(thief)).toEqual(['ID-TAKEN']); expect(thief.closed).not.toBeNull(); expect(host.closed).toBeNull();
  });
  it('go back to their holder, who has come over a new line', async () => {
    const before = await join(ROOM), after = await join(ROOM);
    expect(heard(after)).toEqual(['OPEN']); expect(before.closed).toEqual([1000, 'replaced']);
    await send(await join('guest'), { type: 'OFFER', dst: ROOM });
    expect(heard(before)).toEqual(['OPEN']); expect(heard(after)).toEqual(['OPEN', 'OFFER']);
  });
  it('are free again once their holder has gone', async () => {
    const host = await join(ROOM);
    await broker.webSocketClose(host, 1005, ''); expect(host.closed).toEqual([1000, '']);
    expect(heard(await join(ROOM, 'another'))).toEqual(['OPEN']);
  });
  it('are taken from a browser that crashed without a word, and from nobody who still answers', async () => {
    const crashed = await join('crashed'), speaks = await join('speaks'), echoes = await join('echoes');
    const start = Date.now();
    expect(ctx.storage.alarm).toBe(start + 30_000);
    vi.setSystemTime(start + 60_000); await send(speaks, { type: 'HEARTBEAT' }); echoes.echoed = Date.now();
    vi.setSystemTime(start + 75_000); await broker.alarm(); expect(crashed.closed).toBeNull();
    vi.setSystemTime(start + 75_001); await broker.alarm();
    expect(crashed.closed).toEqual([1001, 'silent']); expect(speaks.closed).toBeNull(); expect(echoes.closed).toBeNull();
    expect(ctx.storage.alarm).toBe(Date.now() + 30_000);
  });
  it('are not looked after while there are none', async () => {
    const ws = await join('a'); ws.close(1000, 'left'); ctx.storage.alarm = null;
    await broker.alarm(); expect(ctx.storage.alarm).toBeNull();
  });
  it('are not given to a caller who leaves something out, or sends far too much', async () => {
    for (const ws of [await join('', 't'), await join('a', ''), await join('a', 't', 'other'), await join('a'.repeat(129)), await join('a', 't'.repeat(129))]) { expect(heard(ws)).toEqual(['ERROR']); expect(ws.closed).not.toBeNull(); }
    expect(ctx.getWebSockets()).toHaveLength(0);
    expect(heard(await join('a'.repeat(128), 't'.repeat(128)))).toEqual(['OPEN']);
  });
});

describe('what the broker passes on', () => {
  it('reaches whom it is for and nobody else, from whoever really sent it', async () => {
    const a = await join('a'), b = await join('b'), c = await join('c');
    for (const type of ['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']) await send(a, { type, src: 'c', dst: 'b', payload: { type } });
    expect(b.sent.slice(1)).toEqual(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE'].map((type) => ({ type, src: 'a', dst: 'b', payload: { type } })));
    expect(heard(a)).toEqual(['OPEN']); expect(heard(c)).toEqual(['OPEN']);
  });
  it('is only what sets up a line: no other kind, nothing broken, nothing huge', async () => {
    const a = await join('a'), b = await join('b');
    for (const m of [{ type: 'OPEN', dst: 'b' }, { type: 'SHOUT', dst: 'b' }, { dst: 'b' }, 'not json', 'null', JSON.stringify({ type: 'OFFER', dst: 'b', payload: 'x'.repeat(65536) })]) await send(a, m);
    await broker.webSocketMessage(a, new ArrayBuffer(8));
    expect(heard(b)).toEqual(['OPEN']); expect(a.closed).toBeNull();
  });
  it('tells a caller at once when nobody has the name, for an offer alone', async () => {
    const a = await join('a');
    await send(a, { type: 'CANDIDATE', dst: 'nobody' }); expect(heard(a)).toEqual(['OPEN']);
    await send(a, { type: 'OFFER', dst: 'nobody' }); expect(a.sent.at(-1)).toEqual({ type: 'EXPIRE', src: 'nobody', dst: 'a' });
  });
  it('tells a caller when the line to the other has died, and lets that name go', async () => {
    const a = await join('a'), b = await join('b'); b.broken = true;
    await send(a, { type: 'OFFER', dst: 'b' });
    expect(a.sent.at(-1)).toEqual({ type: 'LEAVE', src: 'b', dst: 'a' }); expect(b.closed).toEqual([1011, 'dead']);
  });
  it('lets go of someone who says they leave, and of nobody for less', async () => {
    const a = await join('a');
    await send(a, { type: 'OFFER' }); expect(a.closed).toBeNull();
    await send(a, { type: 'LEAVE' }); expect(a.closed).toEqual([1000, 'left']);
  });
  it('answers heartbeats without waking up', () => { expect(ctx.answersAlone).toEqual([{ ask: '{"type":"HEARTBEAT"}', answer: '{"type":"HEARTBEAT"}' }]); });
});

describe('the broker\'s door', () => {
  const ws = { Upgrade: 'websocket' };
  it('lets in pages of the club and turns away the rest', async () => {
    expect(await (await call('GET', '/peerjs?id=a', { ...ws, Origin: HOME })).text()).toBe('through');
    for (const headers of [{ ...ws, Origin: 'https://evil.test' }, ws]) expect((await call('GET', '/peerjs?id=a', headers)).status).toBe(403);
    expect((await call('GET', '/peerjs?id=a')).status).toBe(426);
    expect((await call('GET', '/health', { Origin: 'https://evil.test' })).status).toBe(403);
    expect((await call('GET', '/health', {})).status).toBe(200);
  });
  it('says it is up, gives out fresh names, and lists nobody', async () => {
    const health = await call('GET', '/health');
    expect(await health.json()).toEqual({ ok: true }); expect(health.headers.get('Access-Control-Allow-Origin')).toBe(HOME);
    const [a, b] = [await (await call('GET', '/peerjs/id')).text(), await (await call('GET', '/peerjs/id')).text()];
    expect(a).toMatch(/^[0-9a-f-]{36}$/); expect(a).not.toBe(b);
    expect((await call('GET', '/peerjs/peers')).status).toBe(401);
    expect((await call('GET', '/nothing')).status).toBe(404);
    expect((await call('POST', '/health')).status).toBe(405);
  });
  it('notes which room opened, and nobody\'s address or token', async () => {
    await call('GET', `/peerjs?id=${ROOM}&token=secret`, { ...ws, Origin: HOME, 'CF-Connecting-IP': '9.9.9.9' });
    await call('GET', '/peerjs?id=guest&token=secret', { ...ws, Origin: HOME });
    expect(said.map((s) => JSON.parse(s))).toMatchObject([{ event: 'host', room: 'ABC234', peer: null }, { event: 'connect', room: null, peer: 'guest' }]);
    expect(said.join()).not.toMatch(/secret|9\.9\.9/);
  });
});
