import live from '../server/wrangler.jsonc?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roomPass } from '../api/_user.mjs';
import { FakeSocket, FakeSockets, only } from './fake-worker';

vi.mock('cloudflare:workers', async () => ({ DurableObject: (await import('./fake-worker')).DurableObject }));
// @ts-expect-error
const { default: server, Broker } = await import('../server/worker.js');

const HOME = 'https://club.test', ROOM = 'midnight-movie-club-ABC234';
interface BrokerLike { isPublic(code: string): boolean; fetch(r: Request): Promise<unknown>; webSocketMessage(ws: FakeSocket, data: unknown): Promise<void>; webSocketClose(ws: FakeSocket, code: number, why: string): Promise<void>; alarm(): Promise<void> }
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
const joinFrom = async (address: string, id: string, token = `of ${id}`): Promise<FakeSocket> => { await broker.fetch(new Request(`https://b.test/peerjs?${new URLSearchParams({ id, token, key: 'peerjs' })}`, { headers: { 'CF-Connecting-IP': address } })); return pairs.at(-1)!; };
const list = async (address = '1.1.1.1', more: Record<string, string> = {}): Promise<Response> => await broker.fetch(new Request(`https://b.test/rooms?${new URLSearchParams({ v: '27', seats: '9', ...more })}`, { headers: { 'CF-Connecting-IP': address } })) as Response;
const page = async (more: Record<string, string> = {}): Promise<{ total: number; rooms: { code: string; host: string; guests: number }[] }> => (await list('1.1.1.1', more)).json();
const listed = async (): Promise<unknown> => (await page()).rooms;
const publish = async (code: string, more: Record<string, unknown> = {}, address = code): Promise<number> => { await joinFrom(address, `midnight-movie-club-${code}`); return notice({ code, token: `of midnight-movie-club-${code}`, ...more }, address); };
const notice = async (more: Record<string, unknown> = {}, address = '1.1.1.1'): Promise<number> => ((await broker.fetch(new Request('https://b.test/rooms', { method: 'POST', headers: { 'CF-Connecting-IP': address }, body: JSON.stringify({ code: 'ABC234', token: `of ${ROOM}`, open: true, host: 'Edna', guests: 2, showing: false, v: 27, ...more }) }))) as Response).status;
const TOLD_OFF = { type: 'ERROR', payload: { msg: 'Too many tries' } };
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

describe('whether a room is public, which the coins ask', () => {
  it('is so from when its host says it until they take it back, and never for a room nobody holds', async () => {
    await join(ROOM); expect(broker.isPublic('ABC234')).toBe(false);
    await notice(); expect(broker.isPublic('ABC234')).toBe(true); expect(broker.isPublic('ZZZ999')).toBe(false);
    await notice({ open: false }); expect(broker.isPublic('ABC234')).toBe(false);
  });
  it('ends when the host is gone', async () => {
    const host = await join(ROOM); await notice(); host.close(1000, 'left'); expect(broker.isPublic('ABC234')).toBe(false);
  });
});

describe('who has signed in', () => {
  const SECRET = 'shared by the two', STRANGER = { type: 'ERROR', payload: { msg: 'Sign in first' } };
  const come = async (pass?: string): Promise<FakeSocket> => { await broker.fetch(new Request(`https://b.test/peerjs?${new URLSearchParams({ id: 'guest', token: 't', key: 'peerjs', ...(pass && { pass }) })}`)); return pairs.at(-1)!; };
  const strict = (): void => { broker = new Broker(ctx, { ROOM_PASS_SECRET: SECRET }); };
  const passed = (): string => { vi.stubEnv('ROOM_PASS_SECRET', SECRET); const pass = roomPass()!; vi.unstubAllEnvs(); return pass; };
  it('is not asked until the broker has the secret', async () => { expect(heard(await come())).toEqual(['OPEN']); });
  it('comes in with the pass the site gives them, for seven days', async () => {
    strict();
    const pass = passed(), week = 7 * 24 * 60 * 60 * 1000;
    expect(heard(await come(pass))).toEqual(['OPEN']);
    vi.setSystemTime(Date.now() + week - 1); expect(heard(await come(pass))).toEqual(['OPEN']);
    vi.setSystemTime(Date.now() + 1); expect((await come(pass)).sent).toEqual([STRANGER]);
  });
  it('is told to sign in when the pass is missing, altered or made with another secret', async () => {
    strict();
    const [until, mark] = passed().split('.');
    vi.stubEnv('ROOM_PASS_SECRET', 'another'); const other = roomPass()!; vi.unstubAllEnvs();
    for (const bad of [undefined, 'x', `${until}.`, `${Number(until) + 1}.${mark}`, `9${until}.${mark}`, `${until}.${mark}A`, `${until}.not/a mark`, `soon.${mark}`, other]) {
      const ws = await come(bad); expect(ws.sent, bad).toEqual([STRANGER]); expect(ws.closed).not.toBeNull();
    }
  });
});

describe('the account behind a knock', () => {
  const SECRET = 'shared by the two';
  const passOf = (id?: string): string => { vi.stubEnv('ROOM_PASS_SECRET', SECRET); const pass = roomPass(id)!; vi.unstubAllEnvs(); return pass; };
  const come = async (id: string, pass?: string): Promise<FakeSocket> => { await broker.fetch(new Request(`https://b.test/peerjs?${new URLSearchParams({ id, token: `of ${id}`, key: 'peerjs', ...(pass && { pass }) })}`)); return pairs.at(-1)!; };
  const knock = async (guest: FakeSocket, room = ROOM, payload: Record<string, unknown> = {}): Promise<unknown> => {
    await send(guest, { type: 'OFFER', dst: room, payload: { type: 'data', connectionId: 'c', ...payload } });
    return ((ctx.getWebSockets(room)[0] as unknown as FakeSocket).sent.at(-1)!.payload as { metadata?: { mark?: string } }).metadata?.mark;
  };
  beforeEach(() => { broker = new Broker(ctx, { ROOM_PASS_SECRET: SECRET }); });
  it('is told to the host as a code, the same each time they come, another for anybody else, and another in each room', async () => {
    const other = 'midnight-movie-club-XYZ234'; await come(ROOM, passOf('google:1')); await come(other, passOf('google:1'));
    const ana = await knock(await come('p1', passOf('google:2')));
    vi.setSystemTime(Date.now() + 86_400_000);
    expect(ana).toMatch(/^[0-9a-f]{24}$/); expect(await knock(await come('p2', passOf('google:2')))).toBe(ana);
    expect(await knock(await come('p3', passOf('google:3')))).not.toBe(ana); expect(await knock(await come('p4', passOf('google:2')), other)).not.toBe(ana);
  });
  it('cannot be made up by the guest, and a pass that hides or alters it gives an empty one', async () => {
    await come(ROOM, passOf('google:1')); const full = passOf('google:2'), [until, mark, account, sign] = full.split('.');
    const ana = await knock(await come('p1', full)); expect(await knock(await come('p2', full), ROOM, { metadata: { mark: 'f'.repeat(24) } })).toBe(ana);
    for (const [i, pass] of [`${until}.${mark}`, `${until}.${mark}.${account}`, `${until}.${mark}.${'A'.repeat(22)}.${sign}`].entries()) expect(await knock(await come(`q${i}`, pass), ROOM, { metadata: { mark: ana } }), pass).toBe('');
  });
  it('is not spoken of by a broker without the secret, which still takes out what a guest made up', async () => {
    broker = new Broker(ctx, {}); await come(ROOM); expect(await knock(await come('p1'), ROOM, { metadata: { mark: 'f'.repeat(24) } })).toBeUndefined();
  });
  it('is left out of calls, which carry who is speaking', async () => {
    await come(ROOM, passOf('google:1')); await send(await come('p1', passOf('google:2')), { type: 'OFFER', dst: ROOM, payload: { type: 'media', metadata: { kind: 'voice', from: 1 } } });
    expect((ctx.getWebSockets(ROOM)[0] as unknown as FakeSocket).sent.at(-1)!.payload).toEqual({ type: 'media', metadata: { kind: 'voice', from: 1 } });
  });
});

describe('the line a host writes about a public room', () => {
  it('is on the list as written, can be taken off, and is refused when it is too long or not one line', async () => {
    await join(ROOM); await notice({ about: 'Horror night' }); expect((await page()).rooms[0]).toMatchObject({ host: 'Edna', about: 'Horror night' });
    for (const about of ['x'.repeat(81), 'two\nlines', ' ', 7, null]) expect(await notice({ about }), String(about)).toBe(400);
    vi.setSystemTime(Date.now() + 2000); await notice({ about: '' }); expect((await page()).rooms[0]).toMatchObject({ about: '' });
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

describe('the list of public rooms', () => {
  it('has no room in it until its own host asks, and shows no more than the code, the name, the number, whether a film is on and the host\'s line', async () => {
    await join(ROOM); expect(await listed()).toEqual([]);
    expect(await notice({ token: 'a guess' })).toBe(403); expect(await notice({ code: 'ZZZ999' })).toBe(403); expect(await listed()).toEqual([]);
    expect(await notice()).toBe(200); expect(await listed()).toEqual([{ code: 'ABC234', host: 'Edna', guests: 2, showing: false, about: '' }]);
    expect(await notice({ guests: 3, showing: true })).toBe(200); vi.setSystemTime(Date.now() + 2000); expect(await listed()).toMatchObject([{ guests: 3, showing: true }]);
  });
  it('drops a room at once when it is made private or its host goes, and keeps it over a new line', async () => {
    const host = await join(ROOM); await notice();
    await send(host, { type: 'HEARTBEAT' }); expect(await listed()).toHaveLength(1);
    const again = await join(ROOM); expect(await listed()).toHaveLength(1);
    expect(await notice({ open: false })).toBe(200); expect(await listed()).toEqual([]);
    await notice(); expect(await listed()).toHaveLength(1); again.close(1000, 'left'); await broker.webSocketClose(again, 1000, 'left'); expect(await listed()).toEqual([]);
  });
  it('takes no notice that makes no sense', async () => {
    await join(ROOM);
    for (const bad of [{ host: '' }, { host: ' Edna' }, { host: 'x'.repeat(29) }, { host: 'a\u202eb' }, { host: 5 }, { guests: 0 }, { guests: 65 }, { guests: 1.5 }, { v: 'x' }, { showing: 'yes' }, { open: 'yes' }, { code: 7 }]) expect(await notice(bad), JSON.stringify(bad)).toBe(400);
    expect(await notice({ host: 'x'.repeat(28), guests: 64 })).toBe(200);
  });
  it('comes six at a time, the fullest first and always in the same order, with how many there are', async () => {
    for (let i = 0; i < 8; i++) await publish(`AAAAA${i + 2}`, { guests: 1 + (i % 2) });
    const one = await page(), two = await page({ from: '6' });
    expect([one.total, two.total]).toEqual([8, 8]); expect([...one.rooms, ...two.rooms].map((r) => r.code)).toEqual(['AAAAA3', 'AAAAA5', 'AAAAA7', 'AAAAA9', 'AAAAA2', 'AAAAA4', 'AAAAA6', 'AAAAA8']);
    expect(one.rooms).toHaveLength(6); expect((await page({ from: '-3' })).rooms).toEqual(one.rooms); expect((await page({ from: 'x' })).rooms).toEqual(one.rooms); expect((await page({ from: '60' }))).toEqual({ total: 8, rooms: [] });
  });
  it('is searched by the host\'s name, whatever the capitals and accents', async () => {
    await publish('AAAAA2', { host: 'Zoé' }); await publish('AAAAA3', { host: 'Edna' }); await publish('AAAAA4', { host: 'ZOEY' });
    for (const find of ['zoe', 'ZOÉ', 'oe']) expect((await page({ find })).rooms.map((r) => r.host), find).toEqual(['Zoé', 'ZOEY']);
    expect(await page({ find: 'nobody' })).toEqual({ total: 0, rooms: [] });
  });
  it('leaves out rooms that cannot be entered: full ones, and those of another version', async () => {
    await publish('AAAAA2', { guests: 9 }); await publish('AAAAA3', { guests: 8 }); await publish('AAAAA4', { v: 26 });
    const got = await page(); expect(got.total).toBe(1); expect(got.rooms[0].code).toBe('AAAAA3');
  });
  it('holds five rooms of one network, and leaves space for the others', async () => {
    const open = (n: number, address: string): Promise<number> => publish(`AAAAA${n}`, {}, address);
    for (const n of [2, 3, 4, 5, 6]) expect(await open(n, '1.1.1.1')).toBe(200);
    expect(await open(7, '1.1.1.1')).toBe(429); expect(await open(8, '2.2.2.2')).toBe(200);
    expect(await notice({ code: 'AAAAA2', token: 'of midnight-movie-club-AAAAA2', guests: 4 })).toBe(200);
    expect((await page()).total).toBe(6);
  });
  it('is read and written through the club\'s door alone, in small notices', async () => {
    const asked: string[] = []; env.BROKER = only({ fetch: async (r: Request) => { asked.push(r.method); return Response.json({ rooms: [] }, { status: 200 }); } });
    const post = (size: number, origin = HOME): Promise<Response> => server.fetch(new Request('https://b.test/rooms', { method: 'POST', headers: { Origin: origin, 'Content-Length': String(size) } }), env);
    const said = await call('GET', '/rooms'); expect(await said.json()).toEqual({ rooms: [] }); expect(said.headers.get('Access-Control-Allow-Origin')).toBe(HOME); expect(said.headers.get('Cache-Control')).toBe('no-store');
    expect((await post(2000)).status).toBe(200); expect(asked).toEqual(['GET', 'POST']);
    expect((await post(2001)).status).toBe(413); expect((await post(10, 'https://evil.test')).status).toBe(403); expect((await call('GET', '/rooms', { Origin: 'https://evil.test' })).status).toBe(403);
    expect(asked).toHaveLength(2);
  });
});

describe('how much one network may ask of the broker in a minute', () => {
  it('is sixty knocks at rooms, so that codes cannot be guessed, whichever line they come over', async () => {
    const host = await joinFrom('9.9.9.9', ROOM), a = await joinFrom('1.1.1.1', 'a'), b = await joinFrom('1.1.1.1', 'b'), other = await joinFrom('2.2.2.2', 'c');
    for (let i = 0; i < 60; i++) await send(i % 2 ? a : b, { type: 'OFFER', dst: `midnight-movie-club-GUESS${i}` });
    expect([...a.sent, ...b.sent].filter((m) => m.type === 'EXPIRE')).toHaveLength(60);
    await send(a, { type: 'OFFER', dst: ROOM }); expect(a.sent.at(-1)).toEqual(TOLD_OFF); expect(heard(host)).toEqual(['OPEN']);
    await send(a, { type: 'OFFER', dst: 'b' }); expect(heard(b).at(-1)).toBe('OFFER');
    await send(other, { type: 'OFFER', dst: ROOM }); expect(heard(host)).toEqual(['OPEN', 'OFFER']);
    vi.setSystemTime(Date.now() + 60_000); await send(a, { type: 'OFFER', dst: ROOM }); expect(heard(host)).toHaveLength(3);
  });
  it('is thirty rooms opened, not counting a host who comes back to their own', async () => {
    for (let i = 0; i < 30; i++) expect(heard(await joinFrom('1.1.1.1', `midnight-movie-club-R${i}`))).toEqual(['OPEN']);
    const no = await joinFrom('1.1.1.1', ROOM); expect(no.sent).toEqual([TOLD_OFF]); expect(no.closed).not.toBeNull();
    expect(heard(await joinFrom('1.1.1.1', 'midnight-movie-club-R3'))).toEqual(['OPEN']);
    expect(heard(await joinFrom('1.1.1.1', 'a guest'))).toEqual(['OPEN']); expect(heard(await joinFrom('2.2.2.2', ROOM))).toEqual(['OPEN']);
  });
  it('is a hundred and twenty lines, looks at the list, and sixty notices', async () => {
    for (let i = 0; i < 120; i++) { expect(heard(await joinFrom('1.1.1.1', `g${i}`))).toEqual(['OPEN']); expect((await list()).status).toBe(200); }
    expect((await joinFrom('1.1.1.1', 'late')).sent).toEqual([TOLD_OFF]); expect((await list()).status).toBe(429); expect((await list('2.2.2.2')).status).toBe(200);
    for (let i = 0; i < 60; i++) expect(await notice()).toBe(403);
    expect(await notice()).toBe(429);
  });
  it('is kept without anybody\'s address', async () => {
    const ws = await joinFrom('203.0.113.7', 'a');
    expect(JSON.stringify(ws.deserializeAttachment())).not.toContain('203.0.113'); expect((ws.deserializeAttachment() as unknown as { who: string }).who).toMatch(/^[0-9a-f]{24}$/);
  });
});
