import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countVisit, EVERY, toServer, Visit, type Doing, type Look } from '../src/net/visits';

const MINUTE = 60_000;
interface Told { page: string; room: string; spent: Partial<Record<Doing, number>>; leaving: boolean; pass?: string }
let now: number, look: Look, known: boolean, told: Told[], visit: Visit;
beforeEach(() => {
  now = 1000; told = []; known = true; look = { room: '', doing: [], here: true, who: '', pass: '' };
  visit = new Visit(() => (known ? look : null), (body, leaving) => { const said = JSON.parse(body) as Told; expect(said.leaving).toBe(leaving); told.push(said); }, () => now);
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const pass = (ms: number): void => { for (let gone = 0; gone < ms; gone += 5000) { now += 5000; visit.glance(); } };
const total = (what: Doing): number => told.reduce((n, t) => n + (t.spent[what] ?? 0), 0);

describe('telling the club about a visit', () => {
  it('says at once that somebody opened the page, and then only every five minutes', () => {
    visit.glance(); expect(told).toMatchObject([{ room: '', spent: {}, leaving: false }]); expect(told[0].page).toMatch(/^[0-9a-f]{32}$/);
    pass(EVERY - 5000); expect(told).toHaveLength(1);
    pass(5000); expect(told).toHaveLength(2); expect(told[1].page).toBe(told[0].page);
  });
  it('adds up the seconds of each thing apart, and counts none of them twice', () => {
    visit.glance(); look.doing = ['house', 'piano']; pass(2 * MINUTE); look.doing = ['house']; pass(4 * MINUTE); visit.leave();
    expect([total('house'), total('piano'), total('cards')]).toEqual([360, 120, 0]);
  });
  it('loses no part of a second between two messages', () => {
    look.doing = ['house']; for (let i = 0; i < 900; i++) { now += 1500.5; visit.glance(); }
    visit.leave(); expect(total('house')).toBe(Math.floor(900 * 1500.5 / 1000));
  });
  it('tells at once when a room is entered or left', () => {
    visit.glance(); look.room = 'ABC234'; pass(5000); expect(told.at(-1)!.room).toBe('ABC234'); pass(5000); expect(told).toHaveLength(2);
    look.room = ''; pass(5000); expect(told).toHaveLength(3); expect(told.at(-1)!.room).toBe('');
  });
  it('counts no time while nobody looks, or while the computer slept', () => {
    look.doing = ['house']; visit.glance(); look.here = false; pass(20 * MINUTE); expect(told).toHaveLength(1);
    look.here = true; now += 60 * MINUTE; visit.glance(); expect(total('house')).toBe(0);
    pass(EVERY); expect(total('house')).toBe(300);
  });
  it('still counts when a browser wakes a hidden page only once a minute', () => {
    look.doing = ['house']; look.room = 'ABC234'; for (let i = 0; i < 10; i++) { now += MINUTE; visit.glance(); }
    visit.leave(); expect(total('house')).toBe(600);
  });
  it('says goodbye once, with the last seconds, and nothing after it', () => {
    visit.glance(); look = { ...look, room: 'ABC234', doing: ['house'] }; now += 20_000; visit.leave(); visit.leave(); pass(EVERY);
    expect(told.filter((t) => t.leaving)).toHaveLength(1); expect(told.at(-1)).toMatchObject({ room: '', leaving: true }); expect(total('house')).toBe(20);
  });
  it('says so when a page that was left is shown again, without the time in between', () => {
    look.doing = ['house']; visit.glance(); visit.back(); expect(told).toHaveLength(1);
    visit.leave(); const n = told.length; now += MINUTE; visit.back(); expect(told).toHaveLength(n + 1); expect(told.at(-1)!.leaving).toBe(false); expect(total('house')).toBe(0);
  });
});

describe('telling the club who it is', () => {
  it('waits until it is known whether somebody is signed in, and says nothing for whoever leaves before', () => {
    known = false; pass(20_000); visit.leave(); expect(told).toEqual([]); visit.back(); expect(told).toEqual([]);
    known = true; look.pass = 'sealed'; look.who = 'google:1'; visit.glance(); expect(told).toMatchObject([{ pass: 'sealed' }]);
  });
  it('shows the pass of whoever signs in at once, and none before', () => {
    visit.glance(); expect(told[0]).not.toHaveProperty('pass'); look.who = 'google:1'; look.pass = 'one'; pass(5000);
    expect(told.map((t) => t.pass)).toEqual([undefined, 'one']); look.pass = 'one again'; pass(5000); expect(told).toHaveLength(2);
  });
  it('gives the time spent to whoever spent it when somebody else signs in', () => {
    look.who = 'google:1'; look.pass = 'one'; look.doing = ['house']; visit.glance(); pass(60_000);
    look.who = 'discord:2'; look.pass = 'two'; look.doing = []; pass(5000); look.doing = ['house']; pass(20_000); visit.leave();
    const of = (p: string): number => told.filter((t) => t.pass === p).reduce((n, t) => n + (t.spent.house ?? 0), 0);
    expect([of('one'), of('two')]).toEqual([60, 20]);
  });
});

describe('sending it', () => {
  it('uses a beacon to leave, and an ordinary request when that is refused', () => {
    const beacon = vi.fn(() => true), fetch = vi.fn(() => Promise.reject(new Error('down')));
    vi.stubGlobal('navigator', { sendBeacon: beacon }); vi.stubGlobal('fetch', fetch);
    toServer('{}', true); expect(beacon).toHaveBeenCalledTimes(1); expect(fetch).not.toHaveBeenCalled();
    beacon.mockReturnValue(false); toServer('{}', true); expect(fetch).toHaveBeenCalledTimes(1);
    toServer('{}', false); expect(beacon).toHaveBeenCalledTimes(2); expect(fetch).toHaveBeenLastCalledWith('/visit', { method: 'POST', body: '{}', keepalive: true, headers: { 'Content-Type': 'text/plain' } });
  });
});

describe('a page that counts its visit', () => {
  const open = async (server: string, webdriver = false): Promise<{ fetch: ReturnType<typeof vi.fn>; beacon: ReturnType<typeof vi.fn>; happens: (what: string) => void }> => {
    vi.useFakeTimers(); vi.resetModules(); vi.stubEnv('VITE_VISITS_SERVER', server);
    const fetch = vi.fn(() => Promise.resolve()), beacon = vi.fn(() => true), on = new Map<string, () => void>();
    vi.stubGlobal('fetch', fetch); vi.stubGlobal('navigator', { sendBeacon: beacon, webdriver }); vi.stubGlobal('addEventListener', (what: string, f: () => void) => on.set(what, f));
    (await import('../src/net/visits')).countVisit(() => look); vi.unstubAllEnvs();
    return { fetch, beacon, happens: (what) => on.get(what)!() };
  };
  it('tells the server it was given, keeps telling it, and says goodbye when closed', async () => {
    const { fetch, beacon, happens } = await open('https://visits.test/');
    expect(fetch.mock.calls.map(([url]) => url as string)).toEqual(['https://visits.test/visit']);
    vi.advanceTimersByTime(EVERY + 5000); expect(fetch).toHaveBeenCalledTimes(2);
    happens('pagehide'); expect(beacon).toHaveBeenCalledTimes(1); happens('pageshow'); expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('tells nobody without a server, or when a machine drives the browser', async () => {
    expect((await open('')).fetch).not.toHaveBeenCalled(); vi.useRealTimers();
    expect((await open('https://visits.test', true)).fetch).not.toHaveBeenCalled();
    expect(typeof countVisit).toBe('function');
  });
});
