import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/auth/[step].mjs';
import { roomPass as wanted, forgetPass } from '../src/net/room-pass';
import { seal, USER_COOKIE, whoIs } from '../api/_user.mjs';
import { Account, calledAs, mayEnter, nameToShow, nickOf, readStanding, type Standing } from '../src/net/account';

const HOST = 'www.midnightmovie.club', SECRET = 'a long secret';
interface Answer { code: number; data: Record<string, unknown>; to: string; page: string; cookies: string[]; heads: Record<string, unknown> }

async function call(step: string, query: Record<string, string> = {}, more: { method?: string; headers?: Record<string, string> } = {}): Promise<Answer> {
  const out: Answer = { code: 0, data: {}, to: '', page: '', cookies: [], heads: {} };
  const res = {
    setHeader: (k: string, v: string | string[]) => { out.heads[k] = v; if (k === 'Set-Cookie') out.cookies = [v].flat(); },
    status: (n: number) => { out.code = n; return res; },
    json: (d: Record<string, unknown>) => { out.data = d; }, send: (t: string) => { out.page = t; },
    redirect: (n: number, to: string) => { out.code = n; out.to = to; },
  };
  await handler({ method: more.method ?? 'GET', headers: { host: HOST, ...more.headers }, query: { step, ...query } }, res);
  return out;
}
const plain = (text: string): string => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const jar = (cookies: string[]): string => cookies.map((c) => c.split(';')[0]).join('; ');
const kept = (a: Answer): string | undefined => a.cookies.find((c) => c.startsWith(`${USER_COOKIE}=`));

let asked: { url: string; init: { method?: string; headers: Record<string, string>; body?: string } }[];
let people: Record<string, { ok: boolean; status: number; body: unknown }>;

beforeEach(() => {
  asked = [];
  people = {
    'https://oauth2.googleapis.com/token': { ok: true, status: 200, body: { access_token: 'g-pass' } },
    'https://openidconnect.googleapis.com/v1/userinfo': { ok: true, status: 200, body: { sub: '42', name: 'Edna Mode', given_name: 'Edna' } },
    'https://discord.com/api/oauth2/token': { ok: true, status: 200, body: { access_token: 'd-pass' } },
    'https://discord.com/api/users/@me': { ok: true, status: 200, body: { id: '77', username: 'edna_m', global_name: 'Edna M' } },
  };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET']) vi.stubEnv(k, `the ${k}`);
  vi.stubEnv('SIGN_IN_SECRET', SECRET);
  vi.stubGlobal('fetch', async (url: string, init: (typeof asked)[number]['init']) => { asked.push({ url, init }); const p = people[url]; return { ok: p.ok, status: p.status, json: async () => p.body }; });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function through(door: string, query: Record<string, string> = {}): Promise<Answer> {
  const out = await call('start', { with: door, ...query });
  return call(door, { code: 'a-code', state: new URL(out.to).searchParams.get('state')! }, { headers: { cookie: jar(out.cookies) } });
}

describe('signing in', () => {
  it.each([['google', 'accounts.google.com', 'openid profile'], ['discord', 'discord.com', 'identify']])('%s is asked for no more than who it is, and sends them back to the page they are on', async (door, host, scope) => {
    const out = await call('start', { with: door }), to = new URL(out.to);
    expect(out.code).toBe(302);
    expect(to.host).toBe(host);
    expect(to.searchParams.get('scope')).toBe(scope);
    expect(to.searchParams.get('redirect_uri')).toBe(`https://${HOST}/api/auth/${door}`);
    expect(out.cookies[0]).toMatch(/^__Host-.*; Path=\/; Max-Age=600; HttpOnly; Secure; SameSite=Lax$/);
  });
  it.each([['google', { id: 'google:42', name: 'Edna' }], ['discord', { id: 'discord:77', name: 'Edna M' }]])('through %s they come back as themselves', async (door, user) => {
    const back = await through(door);
    expect(back.page).toContain("postMessage('back')");
    expect(back.heads).toMatchObject({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    expect(kept(back)).toMatch(/; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
    expect(whoIs({ headers: { cookie: jar(back.cookies) } })).toEqual(user);
    expect((await call('me', {}, { headers: { cookie: jar(back.cookies) } })).data).toEqual({ user, doors: ['google', 'discord'] });
  });
  it('someone without a display name is called by the other name they have', async () => {
    people['https://discord.com/api/users/@me'].body = { id: '77', username: 'edna_m', global_name: null };
    expect(whoIs({ headers: { cookie: jar((await through('discord')).cookies) } })?.name).toBe('edna_m');
  });
  it('the code is exchanged with the key that only this browser has', async () => {
    const out = await call('start', { with: 'google' }), q = new URL(out.to).searchParams;
    await call('google', { code: 'a-code', state: q.get('state')! }, { headers: { cookie: jar(out.cookies) } });
    const sent = new URLSearchParams(asked[0].init.body);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sent.get('code_verifier')!)));
    expect(plain(String.fromCharCode(...hash))).toBe(q.get('code_challenge'));
    expect(Object.fromEntries(sent)).toMatchObject({ code: 'a-code', client_secret: 'the GOOGLE_CLIENT_SECRET', redirect_uri: q.get('redirect_uri') });
    expect(asked[1].init.headers.Authorization).toBe('Bearer g-pass');
  });
  it('without a pop-up they return to the room they were invited to, and to nowhere else', async () => {
    expect((await through('google', { page: '1', room: 'ABC234' })).to).toBe('/?room=ABC234');
    expect((await through('google', { page: '1', room: '//evil.test' })).to).toBe('/');
    expect((await through('google', { page: '1' })).to).toBe('/');
  });
});

describe('signing in is refused', () => {
  const nobody = (a: Answer): void => { expect(kept(a)).toBeUndefined(); };
  it('when it was started in another browser, or for the other service', async () => {
    const out = await call('start', { with: 'google' }), state = new URL(out.to).searchParams.get('state')!, cookie = jar(out.cookies);
    for (const a of [
      await call('google', { code: 'c', state }), await call('google', { code: 'c', state: 'x' }, { headers: { cookie } }),
      await call('google', { code: 'c' }, { headers: { cookie } }), await call('discord', { code: 'c', state }, { headers: { cookie } }),
    ]) { expect(a.code).toBe(400); nobody(a); }
    expect(asked).toEqual([]);
  });
  it.each(['https://oauth2.googleapis.com/token', 'https://openidconnect.googleapis.com/v1/userinfo'])('when %s says no', async (url) => {
    people[url].ok = false;
    const back = await through('google');
    nobody(back);
    expect(back.page).toContain('close this window');
  });
  it('when nobody is named', async () => {
    people['https://openidconnect.googleapis.com/v1/userinfo'].body = { name: 'Edna' };
    nobody(await through('google'));
    people['https://openidconnect.googleapis.com/v1/userinfo'].body = { sub: '', name: 'Edna' };
    nobody(await through('google'));
  });
  it('when they changed their mind at the service', async () => {
    const out = await call('start', { with: 'google' });
    const back = await call('google', { error: 'access_denied', state: new URL(out.to).searchParams.get('state')! }, { headers: { cookie: jar(out.cookies) } });
    nobody(back);
    expect(back.code).toBe(200);
    expect(asked).toEqual([]);
  });
  it('at an address the services do not know', async () => {
    const headers = { host: 'some-preview.vercel.app' };
    expect((await call('start', { with: 'google' }, { headers })).code).toBe(404);
    expect((await call('me', {}, { headers })).data).toEqual({ user: null, doors: [] });
  });
  it('without keys: the service is not offered', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect((await call('me')).data.doors).toEqual(['discord']);
    expect((await call('start', { with: 'google' })).code).toBe(503);
    expect((await call('start', { with: 'toString' })).code).toBe(503);
    vi.stubEnv('SIGN_IN_SECRET', '');
    expect((await call('me')).data.doors).toEqual([]);
  });
  it('for steps and methods that do not exist', async () => {
    expect((await call('toString')).code).toBe(404);
    expect((await call('me', {}, { method: 'POST' })).code).toBe(405);
  });
  it('on localhost it comes back without https', async () => {
    const out = await call('start', { with: 'google' }, { headers: { host: 'localhost:3000' } });
    expect(new URL(out.to).searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/google');
  });
});

describe('who someone is', () => {
  const edna = { id: 'google:42', name: 'Edna' };
  const as = (value: string): ReturnType<typeof whoIs> => whoIs({ headers: { cookie: `other=1; ${USER_COOKIE}=${value}` } });
  it('cannot be made up or altered', () => {
    const good = seal(edna, SECRET), [, mark] = good.split('.');
    expect(as(good)).toEqual(edna);
    expect(as(`${plain(JSON.stringify({ ...edna, id: 'google:1', until: 1e15 }))}.${mark}`)).toBeNull();
    expect(as(seal(edna, 'another secret'))).toBeNull();
    for (const bad of ['', '.', 'x', 'x.y', good.slice(0, -1)]) expect(as(bad)).toBeNull();
    expect(whoIs({ headers: {} })).toBeNull();
  });
  it('is forgotten after 30 days', () => {
    vi.useFakeTimers();
    const good = seal(edna, SECRET), day = 24 * 60 * 60 * 1000;
    vi.advanceTimersByTime(30 * day - 1);
    expect(as(good)).toEqual(edna);
    vi.advanceTimersByTime(1);
    expect(as(good)).toBeNull();
  });
  it('is unknown to everybody once the secret is gone', () => {
    const good = seal(edna, SECRET);
    vi.stubEnv('SIGN_IN_SECRET', '');
    expect(as(good)).toBeNull();
  });
});

describe('the pass to the rooms', () => {
  const cookie = `${USER_COOKIE}=${seal({ id: 'google:42', name: 'Edna' }, SECRET)}`;
  it('goes only to someone who has signed in, and only once the site has the secret', async () => {
    expect((await call('me', {}, { headers: { cookie } })).data).not.toHaveProperty('pass');
    vi.stubEnv('ROOM_PASS_SECRET', 'shared');
    expect((await call('me', {}, { headers: { cookie } })).data.pass).toMatch(/^\d{13}\.[\w-]{43}\.[\w-]{22}\.[\w-]{43}$/);
    expect((await call('me')).data).not.toHaveProperty('pass');
  });
  it('comes with one for counting visits, to the same people and only once the site has the secret for it', async () => {
    expect((await call('me', {}, { headers: { cookie } })).data).not.toHaveProperty('visit');
    vi.stubEnv('VISIT_PASS_SECRET', 'shared');
    const { data } = await call('me', {}, { headers: { cookie } });
    expect(data.visit).toMatch(/^[\w-]+\.[\w-]{43}$/); expect(data).not.toHaveProperty('pass'); expect(readStanding(data).visit).toBe(data.visit); expect(readStanding({ visit: 7 }).visit).toBe('');
    expect((await call('me')).data).not.toHaveProperty('visit');
  });
  it('is asked for once an hour, and again after somebody else has signed in', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let n = 0;
    vi.stubGlobal('fetch', async () => ({ json: async () => ({ pass: `pass${++n}` }) }));
    forgetPass();
    expect(await wanted()).toBe('pass1');
    vi.setSystemTime(Date.now() + 3_599_999); expect(await wanted()).toBe('pass1');
    vi.setSystemTime(Date.now() + 1); expect(await wanted()).toBe('pass2');
    forgetPass(); expect(await wanted()).toBe('pass3');
    forgetPass();
  });
  it('is nothing when the site gives none, sends nonsense or does not answer', async () => {
    forgetPass();
    for (const pass of [undefined, 7, 'a&id=b']) { vi.stubGlobal('fetch', async () => ({ json: async () => ({ pass }) })); expect(await wanted()).toBeNull(); }
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    expect(await wanted()).toBeNull();
  });
});

describe('signing out', () => {
  it('forgets them, and only the site itself can ask for it', async () => {
    const out = await call('leave', {}, { method: 'POST', headers: { origin: `https://${HOST}` } });
    expect(out.code).toBe(200);
    expect(out.cookies[0]).toContain(`${USER_COOKIE}=; Path=/; Max-Age=0`);
    for (const headers of [{ origin: 'https://evil.test' }, {}] as Record<string, string>[]) {
      const no = await call('leave', {}, { method: 'POST', headers });
      expect(no.code).toBe(403); expect(no.cookies).toEqual([]);
    }
    expect((await call('leave')).code).toBe(405);
  });
});

describe('the page', () => {
  class Channel { static all: Channel[] = []; onmessage: (() => void) | null = null; constructor(public name: string) { Channel.all.push(this); } }
  let standing: unknown, ok: boolean, kind: string, asks: number, heard: Standing[], opened: string[], went: string[];
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r));
  const page = (popup: boolean): Account => {
    Channel.all = []; heard = []; opened = []; went = []; ok = true; kind = 'application/json'; asks = 0;
    vi.stubGlobal('BroadcastChannel', Channel);
    vi.stubGlobal('window', { open: (url: string) => { opened.push(url); return popup ? {} : null; } });
    vi.stubGlobal('location', { assign: (url: string) => { went.push(url); } });
    vi.stubGlobal('fetch', async (url: string) => { if (url === '/api/auth/leave') standing = { user: null, doors: ['google'] }; else asks++; return { ok, headers: new Headers({ 'content-type': kind }), json: async () => standing }; });
    const a = new Account();
    a.onChange = () => { if (a.known) heard.push(a.standing); };
    return a;
  };
  it('looks again when the pop-up is back, and knows who came', async () => {
    standing = { user: null, doors: ['google'] };
    const a = page(true);
    await a.look();
    a.enter('google', null);
    expect(opened).toEqual(['/api/auth/start?with=google']); expect(went).toEqual([]);
    standing = { user: { id: 'google:42', name: 'Edna' }, doors: ['google'] };
    Channel.all[0].onmessage!(); await settle();
    expect(heard.map((s) => s.user?.name)).toEqual([undefined, 'Edna']);
    await a.leave();
    expect(a.standing.user).toBeNull();
  });
  it('goes there itself when the pop-up is blocked, and remembers the room', () => {
    const a = page(false);
    a.enter('discord', 'ABC234'); a.enter('discord', null);
    expect(went).toEqual(['/api/auth/start?with=discord&page=1&room=ABC234', '/api/auth/start?with=discord&page=1']);
  });
  const EDNA_IN = { user: { id: 'google:42', name: 'Edna' }, doors: ['google'] };
  it.each([
    ['refuses', () => { ok = false; }], ['makes no sense', () => { standing = { error: 'x' }; }], ['sends nothing', () => { standing = null; }],
    ['is out of reach', () => { vi.stubGlobal('fetch', async () => { asks++; throw new Error('offline'); }); }],
  ])('knows nobody and opens no door while the server %s, says so, and asks again ever less often', async (_, breaks) => {
    vi.useFakeTimers();
    const a = page(true);
    breaks();
    let told = 0;
    a.onChange = () => { told++; };
    await a.look();
    expect([a.known, a.silent, told, asks]).toEqual([false, true, 1, 1]);
    await vi.advanceTimersByTimeAsync(999); expect(asks).toBe(1);
    await vi.advanceTimersByTimeAsync(1); expect(asks).toBe(2);
    await vi.advanceTimersByTimeAsync(1999); expect(asks).toBe(2);
    await vi.advanceTimersByTimeAsync(1); expect(asks).toBe(3);
    await vi.advanceTimersByTimeAsync(60_000); const n = asks; expect(a.known).toBe(false);
    await vi.advanceTimersByTimeAsync(15_000); expect(asks).toBe(n + 1);
  });
  it('knows who came as soon as the server answers again, and stops asking', async () => {
    vi.useFakeTimers();
    standing = EDNA_IN;
    const a = page(true);
    ok = false; await a.look(); ok = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect([a.known, a.silent, a.standing.user?.name]).toEqual([true, false, 'Edna']);
    await vi.advanceTimersByTimeAsync(60_000); expect(asks).toBe(2);
  });
  it('does not forget who is inside when a later question gets no answer', async () => {
    vi.useFakeTimers();
    standing = EDNA_IN;
    const a = page(true);
    await a.look(); ok = false; await a.look();
    expect([a.known, a.standing.user?.name, heard.length]).toEqual([true, 'Edna', 1]);
  });
  it('hears only the newest answer', async () => {
    const a = page(true), waiting: ((who: unknown) => void)[] = [];
    vi.stubGlobal('fetch', () => new Promise((r) => { waiting.push((who) => { r({ ok: true, headers: new Headers(), json: async () => who }); }); }));
    const first = a.look(), second = a.look();
    waiting[1](EDNA_IN); await second; waiting[0]({ user: null, doors: ['google'] }); await first;
    expect(a.standing.user?.name).toBe('Edna');
  });
  it('opens to a typed name where there is no sign-in at all: a copy of the page without the server answers with the page', async () => {
    const a = page(true);
    kind = 'text/html'; await a.look();
    expect([a.known, mayEnter(a.standing)]).toEqual([true, true]);
  });
  it('knows nobody after a sign-out, even when the server falls silent then, but still knows them when the sign-out failed', async () => {
    vi.useFakeTimers();
    standing = EDNA_IN;
    const a = page(true), out = (went: boolean): void => { vi.stubGlobal('fetch', async (url: string) => ({ ok: went && url === '/api/auth/leave' })); };
    await a.look(); out(false); await a.leave();
    expect([a.known, a.standing.user?.name]).toEqual([true, 'Edna']);
    out(true); await a.leave();
    expect([a.known, a.standing.user]).toEqual([false, null]);
  });
  it('lets nobody through the door who has not signed in, unless there is no sign-in here at all', () => {
    expect(mayEnter({ user: null, doors: ['discord'], visit: '' })).toBe(false);
    expect(mayEnter({ user: { id: 'google:42', name: 'Edna' }, doors: ['discord'], visit: '' })).toBe(true);
    expect(mayEnter({ user: null, doors: [], visit: '' })).toBe(true);
  });
  it('does not decide who may come in before the server has answered', async () => {
    standing = { user: null, doors: ['google'] };
    const a = page(true);
    expect(a.known).toBe(false);
    await a.look();
    expect(a.known).toBe(true);
  });
  it('keeps the pass to the rooms while the same person stays, and drops it when another comes', async () => {
    const a = page(true);
    let n = 0;
    vi.stubGlobal('fetch', async () => ({ ok: true, headers: new Headers(), json: async () => ({ ...(standing as object), pass: `pass${++n}` }) }));
    standing = { user: { id: 'google:1', name: 'Edna' }, doors: ['google'] };
    await a.look(); forgetPass();
    const first = await wanted();
    await a.look(); expect(await wanted()).toBe(first);
    standing = { user: { id: 'google:2', name: 'Bob' }, doors: ['google'] };
    await a.look(); expect(await wanted()).not.toBe(first);
    forgetPass();
  });
  it('takes only what it knows from the answer', () => {
    for (const odd of [null, 'x', {}, { user: { id: 1, name: 'E' }, doors: 'google' }, { user: { id: 'google:1' } }]) expect(readStanding(odd)).toEqual({ user: null, doors: [], visit: '' });
    expect(readStanding({ doors: ['google', 'myspace', 'discord'] }).doors).toEqual(['google', 'discord']);
  });
  it.each([['Edna', 'Edna'], ['Edna  Mode', 'Edna Mode'], ['Anna Maria de la Cruz', 'Anna Maria de'], ['Maximilian Alexander', 'Maximilian'], ['Bartholomewsonson', 'Bartholomewson'], ['Edna Marigolds Mode', 'Edna Marigolds'], ['', '']])('a name too long for the plate, %s, is cut between words: %s', (name, shown) => {
    expect(nameToShow({ id: 'google:42', name })).toBe(shown);
  });
  it('goes by the nickname, cut to the plate, and by the name of the account when there is none', () => {
    const user = { id: 'google:42', name: 'Edna Mode' };
    expect(calledAs(user, 'Fox')).toBe('Fox');
    expect(calledAs(user, '  The Great Gatsby of the Hall ')).toBe('The Great Gats');
    for (const none of ['', '   ']) expect(calledAs(user, none)).toBe('Edna Mode');
  });
  it('keeps no nickname when what is written is the name of the account, or nothing', () => {
    const user = { id: 'google:42', name: 'Maximilian Alexander' };
    expect(nickOf(user, ' Max ')).toBe('Max');
    for (const none of ['', '  ', 'Maximilian']) expect(nickOf(user, none)).toBe('');
  });
});
