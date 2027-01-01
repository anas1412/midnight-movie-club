import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseServer, PUBLIC } from '../src/net/broker';
import { publicRooms, readPage, tellDirectory } from '../src/net/directory';
import { PROTOCOL } from '../src/net/protocol';

const OURS = parseServer('https://signal.test')!;
const room = { code: 'ABC234', host: 'Edna', guests: 2, showing: true, about: 'Horror night' };
const notice = { ...room, token: 'secret', open: true, v: PROTOCOL };
const START = { from: 0, find: '' };
let asked: [string, RequestInit][], answer: () => Promise<Response>;
beforeEach(() => { asked = []; answer = async () => Response.json({ rooms: [room], total: 1 }); vi.stubGlobal('fetch', (url: string, init: RequestInit) => { asked.push([url, init]); return answer(); }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the list of public rooms, on the page', () => {
  it('comes fresh from our own broker, a page at a time, for this version and this many seats', async () => {
    expect(await publicRooms(9, { from: 12, find: 'zoé & co' }, OURS)).toEqual({ rooms: [room], total: 1 });
    const url = new URL(asked[0][0]); expect(url.origin + url.pathname).toBe('https://signal.test/rooms'); expect(asked[0][1].cache).toBe('no-store');
    expect(Object.fromEntries(url.searchParams)).toEqual({ v: String(PROTOCOL), seats: '9', from: '12', find: 'zoé & co' });
    await publicRooms(9, START, parseServer('https://signal.test/broker')); expect(asked[1][0]).toMatch(/^https:\/\/signal\.test\/broker\/rooms\?/);
  });
  it('leaves out a broken entry, and never says there are fewer rooms than it shows', () => {
    const bad = [{ guests: 0 }, { guests: '2' }, { code: 'abc' }, { code: 7 }, { host: '' }, { host: 5 }].map((b) => ({ ...room, ...b }));
    expect(readPage({ rooms: [...bad, null, { ...room, showing: 'yes' }], total: 40 })).toEqual({ rooms: [{ ...room, showing: false }], total: 40 });
    expect(readPage({ rooms: [{ ...room, about: undefined }, { ...room, about: `  two\nlines ${'x'.repeat(60)}` }], total: 2 }).rooms.map((r) => r.about)).toEqual(['', `two lines ${'x'.repeat(30)}`]);
    for (const total of [0, '3', undefined]) expect(readPage({ rooms: [room], total }).total).toBe(1);
    for (const odd of [null, undefined, {}, { rooms: 'x' }]) expect(readPage(odd)).toEqual({ rooms: [], total: 0 });
  });
  it('tells an empty list from one that does not answer, and from asking too often', async () => {
    answer = async () => Response.json({ rooms: [], total: 0 }); expect(await publicRooms(9, START, OURS)).toEqual({ rooms: [], total: 0 });
    answer = async () => new Response('', { status: 429 }); expect(await publicRooms(9, START, OURS)).toBe('limited');
    answer = async () => new Response('', { status: 404 }); expect(await publicRooms(9, START, OURS)).toBe('unreachable');
    answer = async () => { throw new Error('offline'); }; expect(await publicRooms(9, START, OURS)).toBe('unreachable');
    asked = []; expect(await publicRooms(9, START, null)).toBe('unreachable'); expect(asked).toEqual([]);
  });
  it('is told of a room in a way that needs no asking first, and says whether it took it', async () => {
    expect(await tellDirectory(OURS, notice)).toBe(true);
    const [[url, init]] = asked; expect(url).toBe('https://signal.test/rooms'); expect(init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'text/plain' } }); expect(JSON.parse(init.body as string)).toEqual(notice);
    answer = async () => new Response('', { status: 403 }); expect(await tellDirectory(OURS, notice)).toBe(false);
    answer = async () => { throw new Error('offline'); }; expect(await tellDirectory(OURS, notice)).toBe(false);
  });
  it('is not there on the public broker, where a private room needs none', async () => {
    expect(await tellDirectory(PUBLIC, notice)).toBe(false); expect(await tellDirectory(PUBLIC, { ...notice, open: false })).toBe(true); expect(asked).toEqual([]);
  });
});
