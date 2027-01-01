import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePeer } from './fake-net';
import { house, run, type House, type Player } from './fake-room';
import type { Notice } from '../src/net/directory';
import { PROTOCOL } from '../src/net/protocol';

const told: Notice[] = [];
let takes = true, wait = 20;
vi.mock('../src/net/directory', () => ({ tellDirectory: (_: unknown, n: Notice) => { told.push(n); const ok = takes; return new Promise((r) => setTimeout(() => r(ok), wait)); } }));
vi.mock('../src/net/relay', () => ({ iceServers: () => Promise.resolve([]), hasRelay: () => false }));
vi.mock('../src/net/broker', async () => {
  const { FakePeer } = await import('./fake-net');
  const OWN = { name: 'own', options: { host: 'own' }, probe: null }, PUBLIC = { name: 'public', options: {}, probe: null };
  return { brokers: () => Promise.resolve([OWN, PUBLIC].filter((b) => FakePeer.net.up.has(b.name))) };
});

let h: House;
beforeEach(() => { vi.useFakeTimers(); told.length = 0; takes = true; wait = 20; h = house(); });
afterEach(() => { for (const p of h.players) p.s.close(); vi.useRealTimers(); });
const openRoom = async (p: Player, open: boolean): Promise<string> => { const said = p.s.host(p.x, open); await run(100); return said; };
const TOO_MANY = 'Too many tries from your network. Wait a minute, then try again.';
const refuseAll = (p: Player, when: (id: string) => boolean = () => true, message = 'Too many tries'): void => {
  const Peer = h.net.peerClass(p.browser);
  Object.assign(p.s, { load: () => Promise.resolve(class extends Peer {
    constructor(a?: string | { host?: string }, b?: { host?: string }) {
      super(a, b);
      if (this.broker === 'own' && when(this.id)) { h.net.silent.add('own'); setTimeout(() => { h.net.silent.delete('own'); this.emit('error', { type: 'server-error', message }); }, 15); }
    }
  }) });
};

describe('a private room', () => {
  it('is what a room is unless asked otherwise, and is never told to the list', async () => {
    const [a, b] = await h.room(); await run(60000);
    expect([a.s.isPublic, b.s.isPublic]).toEqual([false, false]); expect(told).toEqual([]);
  });
});

describe('a public room', () => {
  it('is on the list from the start, by its host\'s name and with the proof that it is theirs', async () => {
    const a = h.player('A', 0), code = await openRoom(a, true);
    expect(told).toEqual([{ code, token: expect.stringMatching(/^[0-9a-f]{32}$/), open: true, host: 'A', guests: 1, showing: false, about: '', v: PROTOCOL }]);
    expect(FakePeer.net.peers.at(-1)!.id).toContain(code);
  });
  it('is told again when somebody comes or goes, and now and then so that it is not forgotten', async () => {
    const a = h.player('A', 0), b = h.player('B', 1), code = await openRoom(a, true);
    b.s.join(code); await run(4000); expect(told.map((n) => n.guests)).toEqual([1, 2]);
    b.s.close(); await run(4000); expect(told.map((n) => n.guests)).toEqual([1, 2, 1]);
    await run(24000); expect(told).toHaveLength(3); await run(6000); expect(told).toHaveLength(4);
  });
  it('says on the list when a film is on', async () => {
    const a = h.player('A', 0); await openRoom(a, true); a.s.setShow(true); await run(4000); expect(told.map((n) => n.showing)).toEqual([false, true]);
  });
  it('is known to be public by everyone in it, those who come later too', async () => {
    const [a, b, c] = await h.room(); a.s.setPublic(true); a.s.setPublic(true); await run(100);
    expect([a, b, c].map((p) => p.s.isPublic)).toEqual([true, true, true]); expect(b.heard(/^opened/)).toEqual(['opened true']); expect(told).toHaveLength(1);
    const d = h.player('D', 3); d.s.join(a.s.code); await run(2000); expect(d.s.isPublic).toBe(true); expect(d.heard(/^opened/)).toEqual([]);
    d.s.close(); expect(d.s.isPublic).toBe(false);
  });
  it('is made public or private by the host alone', async () => {
    const [a, b, c] = await h.room(); b.s.setPublic(true); b.link().send({ t: 'open', on: true, about: '' }); await run(3000);
    expect([a, b, c].map((p) => p.s.isPublic)).toEqual([false, false, false]); expect(told).toEqual([]);
  });
  it('is off the list as soon as it is private, even when the list was still being told', async () => {
    const a = h.player('A', 0); wait = 500; await openRoom(a, true); a.s.setPublic(false); expect(told).toHaveLength(1);
    await run(1000); expect(told.map((n) => n.open)).toEqual([true, false]); await run(60000); expect(told).toHaveLength(2);
  });
  it('is announced to its host\'s own page once the list has taken it, and again when it is off, but not at every reminder, and afresh for the next room', async () => {
    const a = h.player('A', 0), heard = (): number => a.heard(/on the list/).length; wait = 500; const opening = a.s.host(a.x, true); await run(300); await opening; expect(told).toHaveLength(1); expect(heard()).toBe(0);
    await run(500); expect(heard()).toBe(1); await run(60000); expect(told.length).toBeGreaterThan(1); expect(heard()).toBe(1);
    a.s.setPublic(false); await run(1000); expect(heard()).toBe(2);
    takes = false; a.s.setPublic(true); await run(3000); expect(heard()).toBe(2); takes = true; await run(12000); expect(heard()).toBe(3);
    a.s.close(); await run(1000); await openRoom(a, true); await run(1000); expect(heard()).toBe(4);
  });
  it('is not left on the list because one word was lost', async () => {
    const a = h.player('A', 0); await openRoom(a, true); takes = false; a.s.setPublic(false); await run(5000); expect(told).toHaveLength(2);
    takes = true; await run(8000); expect(told.map((n) => n.open)).toEqual([true, false, false]); await run(30000); expect(told).toHaveLength(3); expect(a.heard(/unlisted/)).toEqual([]);
  });
  it('says once that the list did not take it, keeps trying, and says so again only after it did', async () => {
    takes = false; const a = h.player('A', 0); await openRoom(a, true); await run(35000);
    expect(a.heard(/unlisted/)).toHaveLength(1); expect(told.length).toBeGreaterThan(2); expect(told.length).toBeLessThan(6); expect(a.s.online).toBe(true);
    takes = true; await run(12000); takes = false; await run(45000); expect(a.heard(/unlisted/)).toHaveLength(2);
  });
  it('stays public under the next host, who tells the list with a proof of their own', async () => {
    const [a, b, c] = await h.room(); a.s.setPublic(true); await run(100); a.s.close(); await run(30000);
    expect(b.s.isHost).toBe(true); expect([b.s.isPublic, c.s.isPublic]).toEqual([true, true]);
    const last = told.at(-1)!; expect(last).toMatchObject({ code: b.s.code, open: true, host: 'B', guests: 2 }); expect(last.token).not.toBe(told[0].token);
  });
  it('carries a line about what is on, which only its host writes, and the next host keeps', async () => {
    const [a, b, c] = await h.room(); a.s.setPublic(true); await run(100); b.s.setAbout('Mine'); b.link().send({ t: 'open', on: true, about: 'Mine' }); await run(100); expect(a.s.about).toBe('');
    a.s.setAbout('  Horror   night '); await run(100); expect([a, b, c].map((p) => p.s.about)).toEqual(['Horror night', 'Horror night', 'Horror night']); expect(told.at(-1)!.about).toBe('Horror night'); expect(b.heard(/^opened/)).toEqual(['opened true']);
    const d = h.player('D', 3); d.s.join(a.s.code); await run(2000); expect(d.s.about).toBe('Horror night');
    a.s.close(); await run(30000); expect(told.at(-1)).toMatchObject({ host: 'B', about: 'Horror night' });
  });
  it('has that line on the list at once, is told apart from a public one still without it, and the next room starts with none', async () => {
    const a = h.player('A', 0); await openRoom(a, true); await run(100); const changes = a.heard(/^changed/).length; a.s.setAbout('Jazz'); await run(50); expect(told.at(-1)!.about).toBe('Jazz'); expect(a.heard(/^changed/)).toHaveLength(changes + 1);
    a.s.setAbout('Jazz'); await run(50); expect(a.heard(/^changed/)).toHaveLength(changes + 1);
    a.s.close(); expect(a.s.about).toBe(''); await run(1000); await openRoom(a, true); expect(told.at(-1)!.about).toBe('');
    const b = h.player('B', 1); b.s.about = 'Old'; b.s.join(a.s.code); expect(b.s.about).toBe('');
  });
  it('tells the list nothing of that line while it is private', async () => {
    const [a] = await h.room(); a.s.setAbout('Secret'); a.s.setPublic(true); await run(100); a.s.setPublic(false); await run(100); expect(told.map((n) => n.about)).toEqual(['Secret', '']);
  });
  it('leaves nothing behind for the next room', async () => {
    const a = h.player('A', 0); await openRoom(a, true); a.s.close(); await run(1000); told.length = 0;
    await openRoom(a, false); await run(60000); expect(a.s.isPublic).toBe(false); expect(told).toEqual([]);
    a.s.close(); await run(1000); await openRoom(a, true); expect(told).toHaveLength(1);
    const b = h.player('B', 1), code = a.s.code; a.s.setPublic(false); b.s.isPublic = true; b.s.join(code); expect(b.s.isPublic).toBe(false);
  });
});

describe('a visitor the house does not know', () => {
  const STRANGER = 'The house does not know you yet. Sign in at the front door again, then try once more.';
  it('is told to sign in again, whether they open a room or ring one', async () => {
    const a = h.player('A', 0); refuseAll(a, undefined, 'Sign in first');
    const said = expect(a.s.host(0)).rejects.toThrow(STRANGER); await run(200); await said; expect(a.s.online).toBe(false);
    const b = h.player('B', 1); refuseAll(b, undefined, 'Sign in first'); b.s.join('ABC234'); await run(8000); expect(b.closed).toBe(STRANGER);
  });
});

describe('too much at once', () => {
  it('is said plainly to someone who opens or rings too often, and is not taken for a missing room', async () => {
    const a = h.player('A', 0); refuseAll(a);
    const said = expect(a.s.host(0)).rejects.toThrow(TOO_MANY); await run(200); await said; expect(a.s.online).toBe(false);
    const b = h.player('B', 1); refuseAll(b); b.s.join('ABC234'); await run(8000); expect(b.closed).toBe(TOO_MANY);
  });
  it('is said to someone whose knock is turned away after the line was open', async () => {
    const b = h.player('B', 1); h.net.up.delete('public'); b.s.join('ABC234'); await run(25);
    FakePeer.net.peers.at(-1)!.emit('error', { type: 'server-error', message: 'Something else' }); await run(5); expect(b.closed).toBe('');
    FakePeer.net.peers.at(-1)!.emit('error', { type: 'server-error', message: 'Too many tries' }); await run(5); expect(b.closed).toBe(TOO_MANY);
  });
  it('in the chat is kept from the others, and whoever wrote it knows', async () => {
    const [a, b, c] = await h.room();
    expect(Array.from({ length: 12 }, (_, i) => b.s.say(`m${i}`)).filter(Boolean)).toHaveLength(10); await run(100);
    expect(a.heard(/^chat/)).toHaveLength(10); expect(c.heard(/^chat/)).toHaveLength(10);
    await run(10000); expect(b.s.say('again')).toBe(true); b.s.close(); expect(b.s.say('to nobody')).toBe(true);
  });
  it('from a changed game is stopped by the host, for that guest alone', async () => {
    const [a, b, c] = await h.room();
    for (let i = 0; i < 40; i++) b.link().send({ t: 'chat', by: 1, text: `m${i}` });
    c.s.say('hello'); await run(100);
    expect(a.heard(/^chat 1/)).toHaveLength(15); expect(c.heard(/^chat 1/)).toHaveLength(15); expect(a.heard(/^chat 2/)).toHaveLength(1);
    await run(10000);
    for (let i = 0; i < 900; i++) b.link().send({ t: 'channel', i: i % 60 });
    b.link().send({ t: 'channel', i: 63 }); await run(100); expect(a.channel).not.toBe(63); expect(a.s.hostIndex).toBe(0); expect(a.roster).toEqual([0, 1, 2]);
    await run(10000); b.link().send({ t: 'channel', i: 63 }); await run(100); expect(a.channel).toBe(63);
  });
  it('is never reached by an evening of walking about, with notes and talk', async () => {
    const [a, b] = await h.room();
    for (let s = 0; s < 40; s++) { for (let k = 0; k < 10; k++) { b.s.playNotes([[60, 1, 0]]); await run(100); } }
    expect(a.heard(/^played 1/)).toHaveLength(400); expect(Date.now() - a.seen.get(1)!.at).toBeLessThan(200);
  });
});

describe('closing a room', () => {
  it('sends everybody home and hands it to nobody', async () => {
    const [a, b, c] = await h.room(), code = a.s.code; a.s.quit(); await run(30000);
    expect([a, b, c].map((p) => p.closed)).toEqual(['Your room is closed', 'The host closed the room', 'The host closed the room']);
    expect([a, b, c].map((p) => p.s.online)).toEqual([false, false, false]); expect(h.net.holder('own', `midnight-movie-club-${code}`)).toBeUndefined();
    await openRoom(a, false); expect(a.s.isHost).toBe(true);
  });
  it('is the host\'s to do: a guest only leaves, and the others stay', async () => {
    const [a, b, c] = await h.room(); b.link().send({ t: 'over' }); await run(500); expect([a.closed, c.closed]).toEqual(['', '']);
    b.s.quit(); await run(3000); expect(b.closed).toBe(`You left room ${a.s.code}`); expect(a.roster).toEqual([0, 2]); expect(c.roster).toEqual([0, 2]); expect(c.closed).toBe('');
  });
  it('does nothing for someone who is in none', () => { const p = h.player('A', 0); p.s.quit(); expect(p.log).toEqual([]); });
});
