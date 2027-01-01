import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { house, run, type House } from './fake-room';
import type { Notice } from '../src/net/directory';
import { PUT_OUT, STALE } from '../src/net/session';

const told: Notice[] = [];
let takes = true;
vi.mock('../src/net/directory', () => ({ tellDirectory: (_: unknown, n: Notice) => { told.push(n); const ok = takes; return new Promise((r) => setTimeout(() => r(ok), 20)); } }));
vi.mock('../src/net/relay', () => ({ iceServers: () => Promise.resolve([]), hasRelay: () => false }));
vi.mock('../src/net/broker', async () => {
  const { FakePeer } = await import('./fake-net');
  const OWN = { name: 'own', options: { host: 'own' }, probe: null }, PUBLIC = { name: 'public', options: {}, probe: null };
  return { brokers: () => Promise.resolve([OWN, PUBLIC].filter((b) => FakePeer.net.up.has(b.name))) };
});

let h: House;
beforeEach(() => { vi.useFakeTimers(); told.length = 0; takes = true; h = house(); });
afterEach(() => { for (const p of h.players) p.s.close(); vi.useRealTimers(); });
const renew = async (host: { s: { newCode(): Promise<boolean>; code: string } }): Promise<[string, string]> => { const from = host.s.code, made = host.s.newCode(); await run(200); expect(await made).toBe(true); expect(host.s.code).not.toBe(from); return [from, host.s.code]; };

describe('a new code for the room', () => {
  it('keeps everybody in, without a line, a voice or a word lost, and everybody knows it', async () => {
    const [a, b, c] = await h.room(), line = b.link(), room = a.s.room; expect(room).toBe(a.s.code); expect(b.s.room).toBe(room);
    for (const p of [a, b, c]) { p.s.setVoice({ getAudioTracks: () => [] } as never); } await run(15000);
    for (const p of [a, b, c]) { p.voiced.length = 0; p.log.length = 0; }
    const [from, to] = await renew(a); await run(20000);
    expect([a, b, c].map((p) => [p.s.code, p.s.room, p.closed, p.note])).toEqual([[to, room, '', ''], [to, room, '', ''], [to, room, '', '']]);
    expect(b.link()).toBe(line); expect([a, b, c].map((p) => p.voiced)).toEqual([[], [], []]); expect([a, b, c].map((p) => p.heard(/^roster/))).toEqual([[], [], []]); expect(b.heard(/^moved/)).toEqual([`moved ${from} ${to}`]);
    b.s.say('still here'); await run(100); expect(c.heard(/^chat/)).toEqual(['chat 1 still here']);
  });
  it('leaves the voices alone where there is no studio and they go from one to another', async () => {
    h.studios.up = false; const all = await h.room(); for (const p of all) p.s.setVoice({ getAudioTracks: () => [] } as never); await run(15000); expect(all.map((p) => p.voices.size)).toEqual([2, 2, 2]);
    for (const p of all) p.voiced.length = 0; await renew(all[0]); await run(20000); expect(all.map((p) => p.voiced)).toEqual([[], [], []]); expect(all.map((p) => p.voices.size)).toEqual([2, 2, 2]);
    const d = h.player('D', 3); d.s.join(all[0].s.code); d.s.setVoice({ getAudioTracks: () => [] } as never); await run(20000); expect(d.voices.size).toBe(3);
  });
  it('does not touch the film, whether the host shows it or a guest', async () => {
    for (const who of [0, 1]) {
      h.studios.up = false; const all = await h.room(), from = all[who], others = all.filter((p) => p !== from); await run(15000);
      from.s.startShare('film' as never); await run(2000); expect(others.map((p) => p.screen)).toEqual(['film', 'film']);
      const calls = h.net.calls.length; for (const p of all) p.log.length = 0;
      await renew(all[0]); await run(10000); expect(others.map((p) => p.heard(/^screen/))).toEqual([[], []]); expect(h.net.calls).toHaveLength(calls);
      for (const p of all) p.s.close(); await run(1000);
    }
  });
  it('lets newcomers in, and the old one does not, and says so', async () => {
    const [a] = await h.room(), [from, to] = await renew(a), d = h.player('D', 3), e = h.player('E', 4);
    d.s.join(from); e.s.join(to); await run(2000); expect(d.closed).toBe(STALE); expect(a.roster).toEqual([0, 1, 2, 4]); expect(e.s.room).toBe(from); expect(e.s.code).toBe(to);
    const [, third] = await renew(a), f = h.player('F', 5), g = h.player('G', 6); f.s.join(to); g.s.join(third); await run(2000); expect(f.closed).toBe(STALE); expect(a.roster).toEqual([0, 1, 2, 4, 6]);
  });
  it('is found by a guest whose link was down meanwhile, by way of the old one', async () => {
    const [a, b] = await h.room(); h.net.cut(b.browser, true); await run(15000); expect(a.roster).toEqual([0, 2]);
    const [, to] = await renew(a); h.net.cut(b.browser, false); await run(20000); expect(b.closed).toBe(''); expect(b.s.code).toBe(to); expect(a.roster).toEqual([0, 1, 2]); expect(b.s.isHost).toBe(false);
  });
  it('does not bring back a guest who was removed', async () => {
    const [a, b] = await h.room(); a.s.remove(1); await run(1000); const [from, to] = await renew(a);
    for (const code of [from, to]) { b.closed = ''; b.s.join(code); await run(2000); expect(b.closed).toBe(PUT_OUT); }
  });
  it('is the one the next host keeps, in the same room', async () => {
    const [a, b, c] = await h.room(), [from, to] = await renew(a); a.s.giveHost(1); await run(10000);
    expect(b.s.isHost).toBe(true); expect([a, b, c].map((p) => [p.s.code, p.s.room, p.closed])).toEqual([[to, from, ''], [to, from, ''], [to, from, '']]);
    a.s.close(); await run(1000); const d = h.player('D', 3); d.s.join(to); await run(2000); expect(d.s.room).toBe(from); expect(h.net.holder('own', `midnight-movie-club-${from}`)).toBeUndefined();
  });
  it('takes the place of the old one on the list', async () => {
    const [a] = await h.room(); a.s.setPublic(true); await run(100); const proof = told.at(-1)!.token; told.length = 0;
    const [from, to] = await renew(a); expect(told.map((n) => [n.code, n.open])).toEqual([[from, false], [to, true]]); expect(told[0].token).toBe(proof); expect(told[1].token).not.toBe(proof);
  });
  it('shuts the old door for good when the list keeps naming it', async () => {
    const [a, b] = await h.room(); a.s.setPublic(true); await run(100); takes = false; const [from] = await renew(a); await run(5000);
    expect(h.net.holder('own', `midnight-movie-club-${from}`)).toBeUndefined(); expect(a.roster).toEqual([0, 1, 2]); expect(b.closed).toBe('');
    a.s.quit(); await run(1000); expect(b.closed).toBe('The host closed the room');
  });
  it('leaves no name behind once the room is closed, however many there were', async () => {
    const [a, b] = await h.room(); for (let i = 0; i < 6; i++) await renew(a); expect([...h.net.names.get('own')!.keys()].filter((n) => n.startsWith('midnight'))).toHaveLength(4); await run(20000); expect(a.roster).toEqual([0, 1, 2]);
    a.s.quit(); await run(1000); expect(b.closed).toBe('The host closed the room'); expect([...h.net.names.get('own')!.keys()].filter((n) => n.startsWith('midnight'))).toEqual([]);
  });
  it('is the host\'s to make, one at a time, and the old one stays when it fails', async () => {
    const [a, b] = await h.room(); expect(await b.s.newCode()).toBe(false); b.link().send({ t: 'moved', code: 'ABC234' }); await run(100); expect(a.s.code).toBe(b.s.code);
    const from = a.s.code, first = a.s.newCode(); expect(await a.s.newCode()).toBe(false); await run(200); expect(await first).toBe(true); expect(a.s.code).not.toBe(from);
    const now = a.s.code; h.net.silent.add('own'); const fails = a.s.newCode(); await run(9000); expect(await fails).toBe(false); expect(a.s.code).toBe(now); h.net.silent.delete('own');
    const d = h.player('D', 3); d.s.join(now); await run(2000); expect(a.roster).toEqual([0, 1, 2, 3]);
  });
});
