import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { house, run, type House, type Player } from './fake-room';
import { PUT_OUT } from '../src/net/session';

vi.mock('../src/net/relay', () => ({ iceServers: () => Promise.resolve([]), hasRelay: () => false }));
vi.mock('../src/net/broker', async () => {
  const { FakePeer } = await import('./fake-net');
  const OWN = { name: 'own', options: { host: 'own' }, probe: null }, PUBLIC = { name: 'public', options: {}, probe: null };
  return { brokers: () => Promise.resolve([OWN, PUBLIC].filter((b) => FakePeer.net.up.has(b.name))) };
});

let h: House;
beforeEach(() => { vi.useFakeTimers(); h = house(); });
afterEach(() => { for (const p of h.players) p.s.close(); vi.useRealTimers(); });
const ANA = 'a'.repeat(24), BEN = 'b'.repeat(24);
const marked = (p: Player, mark: string): Player => { p.browser.mark = mark; return p; };
const refreshed = (name: string, want: number, mark?: string): Player => { const p = h.player(name, want); if (mark !== undefined) marked(p, mark); return p; };
const full = async (): Promise<[Player, Player, Player]> => {
  const a = h.player('A', 0), b = marked(h.player('B', 1), ANA), c = marked(h.player('C', 2), BEN), code = await h.open(a);
  b.s.join(code); c.s.join(code); await run(2000);
  return [a, b, c];
};

describe('a guest the host removes', () => {
  it('goes at once, is told why, and the others stay', async () => {
    const [a, b, c] = await full(); expect(a.s.remove(1)).toBe(true); expect(a.roster).toEqual([0, 2]); await run(100); expect(c.roster).toEqual([0, 2]); await run(900);
    expect(b.closed).toBe(PUT_OUT); expect(b.s.online).toBe(false); expect([a.closed, c.closed]).toEqual(['', '']); expect([a.roster, c.roster]).toEqual([[0, 2], [0, 2]]);
  });
  it('stops showing their screen', async () => {
    const [a, b, c] = await full(); b.s.startShare('film' as never); await run(1000); expect(c.screen).not.toBeNull();
    a.s.remove(1); await run(1000); expect([a.screen, c.screen]).toEqual([null, null]);
  });
  it('cannot come back with the code, not even after a refresh or under another name, while anybody else can', async () => {
    const [a, b] = await full(), { code } = a.s; a.s.remove(1); await run(1000);
    b.closed = ''; b.s.join(code); await run(2000); expect(b.closed).toBe(PUT_OUT);
    const again = refreshed('Someone', 4, ANA), other = refreshed('D', 5, 'd'.repeat(24)); again.s.join(code); other.s.join(code); await run(2000);
    expect(again.closed).toBe(PUT_OUT); expect(again.heard(/^door/)).toEqual([]); expect(a.roster).toEqual([0, 2, 5]);
  });
  it('is not let in by hiding who they are', async () => {
    const [a] = await full(); const early = refreshed('E', 3, ''); early.s.join(a.s.code); await run(2000); expect(a.roster).toEqual([0, 1, 2, 3]);
    a.s.remove(1); await run(1000); const hidden = refreshed('F', 4, ''); hidden.s.join(a.s.code); await run(2000); expect(hidden.closed).toBe(PUT_OUT);
  });
  it('is known by their open page alone when the server says nothing about accounts', async () => {
    const [a, b, c] = await h.room(); a.s.remove(1); await run(1000);
    b.closed = ''; b.s.join(a.s.code); await run(2000); expect(b.closed).toBe(PUT_OUT); expect(a.roster).toEqual([0, 2]);
    const d = h.player('D', 3); d.s.join(a.s.code); await run(2000); expect(c.roster).toEqual([0, 2, 3]);
  });
  it('stays out under the next host, and under the one after', async () => {
    const [a, b, c] = await full(), { code } = a.s; a.s.remove(1); await run(1000); a.s.giveHost(2); await run(10000);
    expect(c.s.isHost).toBe(true); expect(a.s.keptOut.map((o) => o.name)).toEqual(['B']);
    b.closed = ''; b.s.join(code); await run(2000); expect(b.closed).toBe(PUT_OUT);
    c.s.close(); await run(30000); expect(a.s.isHost).toBe(true);
    const again = refreshed('B', 1, ANA); again.s.join(code); await run(2000); expect(again.closed).toBe(PUT_OUT);
  });
  it('is kept out by the account they had under an earlier host', async () => {
    const [a, b, c] = await full(); a.s.giveHost(2); await run(10000); c.s.remove(1); await run(1000); expect(b.closed).toBe(PUT_OUT);
    const again = refreshed('B', 1, ANA); again.s.join(c.s.code); await run(2000); expect(again.closed).toBe(PUT_OUT);
  });
  it('may come in again once the host lets them', async () => {
    const [a, b, c] = await full(); a.s.remove(1); a.s.remove(2); await run(1000); a.s.letIn(a.s.keptOut.find((o) => o.name === 'B')!.k);
    expect(a.s.keptOut.map((o) => o.name)).toEqual(['C']); b.closed = ''; b.s.join(a.s.code); c.closed = ''; c.s.join(a.s.code); await run(2000); expect(b.closed).toBe(''); expect(c.closed).toBe(PUT_OUT); expect(a.roster).toEqual([0, 1]);
  });
  it('may come into the host\'s next room', async () => {
    const [a, b] = await full(); a.s.remove(1); await run(1000); a.s.quit(); await run(1000);
    const code = await h.open(a); expect(a.s.keptOut).toEqual([]); b.closed = ''; b.s.join(code); await run(2000); expect(b.closed).toBe(''); expect(a.roster).toEqual([0, 1]);
  });
  it('is the same one after they changed guest at the mirror', async () => {
    const [a, b] = await full(); b.s.change(6); await run(500); expect(a.s.remove(1)).toBe(false); expect(a.s.remove(6)).toBe(true); await run(1000); expect(b.closed).toBe(PUT_OUT);
    const again = refreshed('B', 1, ANA); again.s.join(a.s.code); await run(2000); expect(again.closed).toBe(PUT_OUT);
  });
});

describe('who may remove', () => {
  it('is the host alone, and not themselves, nor somebody who is not there', async () => {
    const [a, b, c] = await full(); expect(b.s.remove(2)).toBe(false); expect(a.s.remove(0)).toBe(false); expect(a.s.remove(7)).toBe(false);
    b.link().send({ t: 'out' }); b.link().send({ t: 'keepout', out: [{ k: 'c'.repeat(32), name: 'C', mark: BEN }] }); await run(1000);
    expect([a, b, c].map((p) => p.closed)).toEqual(['', '', '']); expect(a.s.keptOut).toEqual([]);
  });
});
