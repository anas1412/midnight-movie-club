import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseServer, PUBLIC } from '../src/net/broker';
import { publicRooms, readListings, tellDirectory } from '../src/net/directory';
import { PROTOCOL } from '../src/net/protocol';

const OURS = parseServer('https://signal.test')!;
const room = { code: 'ABC234', host: 'Edna', guests: 2, v: PROTOCOL };
const notice = { ...room, token: 'secret', open: true };
let asked: [string, RequestInit][], answer: () => Promise<Response>;
beforeEach(() => { asked = []; answer = async () => Response.json({ rooms: [room] }); vi.stubGlobal('fetch', (url: string, init: RequestInit) => { asked.push([url, init]); return answer(); }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the list of public rooms, on the page', () => {
  it('comes fresh from our own broker', async () => {
    expect(await publicRooms(9, OURS)).toEqual([{ code: 'ABC234', host: 'Edna', guests: 2 }]);
    expect(asked[0][0]).toBe('https://signal.test/rooms'); expect(asked[0][1].cache).toBe('no-store');
    await publicRooms(9, parseServer('https://signal.test/broker')); expect(asked[1][0]).toBe('https://signal.test/broker/rooms');
  });
  it('leaves out what cannot be entered: a full room, another version, or a broken entry', () => {
    const bad = [{ guests: 9 }, { guests: 0 }, { guests: '2' }, { v: PROTOCOL - 1 }, { code: 'abc' }, { code: 7 }, { host: '' }, { host: 5 }].map((b) => ({ ...room, ...b }));
    expect(readListings({ rooms: [...bad, null, { ...room, guests: 8 }] }, 9)).toEqual([{ code: 'ABC234', host: 'Edna', guests: 8 }]);
    for (const odd of [null, {}, { rooms: 'x' }]) expect(readListings(odd, 9)).toEqual([]);
  });
  it('tells an empty list from one that does not answer, and from asking too often', async () => {
    answer = async () => Response.json({ rooms: [] }); expect(await publicRooms(9, OURS)).toEqual([]);
    answer = async () => new Response('', { status: 429 }); expect(await publicRooms(9, OURS)).toBe('limited');
    answer = async () => new Response('', { status: 404 }); expect(await publicRooms(9, OURS)).toBe('unreachable');
    answer = async () => { throw new Error('offline'); }; expect(await publicRooms(9, OURS)).toBe('unreachable');
    asked = []; expect(await publicRooms(9, null)).toBe('unreachable'); expect(asked).toEqual([]);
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
