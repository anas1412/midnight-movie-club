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

const stream = (name: string): MediaStream => ({ name }) as unknown as MediaStream;
const shown = (p: Player): string | null => (p.screen as { name: string } | null)?.name ?? null;
const speak = async (list: Player[]): Promise<void> => { for (const p of list) { p.s.setVoice({ name: p.name, getAudioTracks: () => [] } as never); p.s.swapVoice(stream(p.name) as never); } await run(15000); };
const fresh = (list: Player[]): void => { for (const p of list) { p.log.length = 0; p.voiced.length = 0; } };
const names = (): string[] => [...h.net.names.get('own')!.keys()].filter((n) => n.startsWith('midnight'));
const rosters = (p: Player): string[] => [...new Set(p.heard(/^roster/))];
const settled = (list: Player[], host: number, roster: number[]): void => {
  for (const p of list) expect({ closed: p.closed, note: p.note, roster: p.roster, host: p.s.hostIndex, isHost: p.s.isHost }, p.name).toEqual({ closed: '', note: '', roster, host, isHost: p.s.me === host });
};
const longestGap = async (list: Player[], ms: number): Promise<number> => {
  let most = 0;
  for (let t = 0; t < ms; t += 10) { await run(10); for (const p of list) for (const q of list) if (p !== q) most = Math.max(most, Date.now() - (p.seen.get(q.s.me)?.at ?? 0)); }
  return most;
};
const four = async (): Promise<[Player, Player, Player, Player]> => { const three = await h.room(), d = h.player('D', 3); d.s.join(three[0].s.code); await run(2000); return [...three, d]; };

describe('a host who leaves', () => {
  it('is the only one anybody sees go, and the others never stand still', async () => {
    const [a, ...rest] = await four(); fresh(rest); a.s.close(); expect(await longestGap(rest, 5000)).toBeLessThan(300);
    settled(rest, 1, [1, 2, 3]); for (const p of rest) { expect(rosters(p)).toEqual(['roster 1,2,3']); expect(p.heard(/^(note|assigned)/)).toEqual([]); expect(p.roster.map((i) => p.s.nameOf(i))).toEqual(['B', 'C', 'D']); }
  });
  it('takes no voice but their own along, and not the screen somebody else shares', async () => {
    for (const up of [true, false]) {
      h = house(); h.studios.up = up; const all = await h.room(), [a, b, c] = all; await speak(all); c.s.startShare(stream('film')); await run(1000); fresh(all);
      a.s.close(); await run(5000); expect([b.voiced, c.voiced].map((v) => [...new Set(v)]), `studio ${up}`).toEqual([['0 off'], ['0 off']]); expect(b.heard(/^screen off/), `studio ${up}`).toEqual([]); expect([shown(b), shown(c)]).toEqual(['film', null]); expect(c.heard(/^unshare/)).toEqual([]); for (const p of all) p.s.close();
    }
  });
  it('takes the screen they shared themselves along', async () => {
    for (const up of [true, false]) { h = house(); h.studios.up = up; const [a, b, c] = await h.room(); a.s.startShare(stream('film')); await run(15000); expect([shown(b), shown(c)]).toEqual(['film', 'film']); a.s.close(); await run(1000); expect([shown(b), shown(c)], `studio ${up}`).toEqual([null, null]); b.s.startShare(stream('next')); await run(1000); expect(shown(c)).toBe('next'); for (const p of [b, c]) p.s.close(); }
  });
  it('leaves the lock, the public room and its line as they were, and the way in open', async () => {
    const [a, b, c] = await h.room(), { code } = a.s; a.s.setLock(true); a.s.setPublic(true); a.s.setAbout('Horror night'); await run(200); a.s.close(); await run(2000);
    expect([b, c].map((p) => [p.s.locked, p.s.isPublic, p.s.about, p.s.code])).toEqual([[true, true, 'Horror night', code], [true, true, 'Horror night', code]]);
    const d = h.player('D', 0); d.s.join(code); await run(2000); settled([b, c, d], 1, [0, 1, 2]); expect(names()).toEqual([`midnight-movie-club-${code}`]);
  });
  it('leaves the clock of the room running, so that no film jumps', async () => {
    const a = h.player('A', 0), b = h.player('B', 1), c = h.player('C', 2), code = await h.open(a); a.s.clock.offset = 5000; b.s.join(code); c.s.join(code); await run(10000); expect([b, c].map((p) => Math.round(p.s.clock.offset / 100))).toEqual([50, 50]);
    a.s.close(); await run(100); expect(b.s.isHost).toBe(true); expect([b, c].map((p) => Math.round(p.s.clock.offset / 100))).toEqual([50, 50]); await run(30000); expect([b, c].map((p) => Math.round(p.s.clock.offset / 100))).toEqual([50, 50]);
  });
  it('may take the one next in line along: the room goes at once to the one after them', async () => {
    const [a, b, c, d] = await four(); b.s.close(); a.s.close(); await run(500); settled([c, d], 2, [2, 3]);
  });
  it('is followed by one host after another, until one is left', async () => {
    const [a, b, c, d] = await four(), { code } = a.s; a.s.close(); await run(1500); b.s.close(); await run(1500); settled([c, d], 2, [2, 3]); c.s.close(); await run(1500); settled([d], 3, [3]); expect(names()).toEqual([`midnight-movie-club-${code}`]); d.s.close(); expect(names()).toEqual([]);
  });
  it('is followed by the same one after that one changed guest', async () => {
    const [a, b, c] = await h.room(); b.s.change(7); await run(200); a.s.change(4); await run(200); a.s.close(); await run(1000); settled([b, c], 7, [2, 7]);
  });
  it('leaves the next host able to keep out whoever they remove, after a refresh too', async () => {
    const [a, b, c] = await h.room(), ana = 'a'.repeat(24), d = h.player('D', 3); d.browser.mark = ana; d.s.join(a.s.code); await run(2000); a.s.close(); await run(1000); expect(b.s.remove(3)).toBe(true); await run(1000); expect(d.closed).toBe(PUT_OUT);
    const again = h.player('E', 4); again.browser.mark = ana; again.s.join(b.s.code); await run(2000); expect(again.closed).toBe(PUT_OUT); settled([b, c], 1, [1, 2]);
  });
});

describe('a host who leaves with others', () => {
  const seven = async (): Promise<Player[]> => { const all = [h.player('A', 0)], code = await h.open(all[0]); for (let i = 1; i < 7; i++) { const p = h.player('BCDEFG'[i - 1], i); p.s.join(code); await run(700); all.push(p); } await run(5000); return all; };
  const unmoved = (list: Player[]): void => { for (const p of list) expect(p.heard(/^(note|assigned)/), p.name).toEqual([]); };
  it('leaves the rest going on, however many go and in whatever order', async () => {
    for (const [order, pause] of [[[0, 1, 2, 3, 4], 0], [[1, 2, 3, 4, 0], 0], [[4, 3, 2, 1, 0], 20], [[0, 1, 2, 3, 4], 20], [[2, 0, 4, 1, 3], 60]] as const) {
      h = house(); const all = await seven(), rest = [all[5], all[6]]; await speak(all); fresh(rest); for (const i of order) { all[i].s.close(); await run(pause); }
      expect(await longestGap(rest, 5000), `${order}`).toBeLessThan(300); settled(rest, 5, [5, 6]); unmoved(rest); expect(rest.map((p) => p.voiced.filter((v) => !/^[0-4] off$/.test(v)))).toEqual([[], []]); await run(40000); settled(rest, 5, [5, 6]); expect(names()).toHaveLength(1); for (const p of rest) p.s.close();
    }
  });
  it('leaves the last one the room at once', async () => { const all = await seven(); fresh(all); for (const p of all.slice(0, 6)) p.s.close(); await run(200); settled([all[6]], 6, [6]); unmoved([all[6]]); });
  it('whose pages die without a word, leaves the rest waiting no longer than for one of them', async () => {
    const all = await seven(), rest = all.slice(4); fresh(rest); for (const p of all.slice(1, 4)) { h.net.crash(p.peer()); p.asleep = true; } all[0].s.close(); expect(await longestGap(rest, 8000)).toBeLessThan(2500); unmoved(rest); await run(40000); settled(rest, 4, [4, 5, 6]);
    h = house(); const more = await seven(), two = [more[5], more[6]]; fresh(two); for (const p of more.slice(0, 5)) { h.net.crash(p.peer()); p.asleep = true; } expect(await longestGap(two, 20000)).toBeLessThan(12000); unmoved(two); await run(30000); settled(two, 5, [5, 6]);
  });
  it('after giving the room away, takes the new one along just as well', async () => {
    const all = await seven(), rest = all.slice(3); fresh(rest); all[0].s.giveHost(1); await run(1000); for (const i of [1, 0, 2]) all[i].s.close(); expect(await longestGap(rest, 5000)).toBeLessThan(300); settled(rest, 3, [3, 4, 5, 6]); unmoved(rest);
  });
  it('leaves the next host the list of who is who, to keep somebody out by their account', async () => {
    const [a, b, c] = await h.room(), ana = 'a'.repeat(24), d = h.player('D', 3); d.browser.mark = ana; d.s.join(a.s.code); await run(2000); b.s.close(); a.s.close(); await run(1000); settled([c, d], 2, [2, 3]); expect(c.s.remove(3)).toBe(true); await run(1000);
    const again = h.player('E', 4); again.browser.mark = ana; again.s.join(c.s.code); await run(2000); expect(again.closed).toBe(PUT_OUT);
  });
});

describe('a host whose page dies', () => {
  it('is given up once everybody lost them, and nobody else goes', async () => {
    const [a, ...rest] = await four(); fresh(rest); h.net.crash(a.peer()); a.asleep = true; await run(10000); settled(rest, 1, [1, 2, 3]); await run(90000); settled(rest, 1, [1, 2, 3]);
    for (const p of rest) { expect(rosters(p).filter((r) => r !== 'roster 0,1,2,3')).toEqual(['roster 1,2,3']); expect(p.heard(/^note/)).toEqual([]); } expect(names()).toHaveLength(1);
  });
  it('keeps the room when only the next in line, or only another guest, lost them', async () => {
    for (const who of [1, 2]) { h = house(); const all = await h.room(), from = all[who], others = all.filter((p) => p !== from), line = from.link(); fresh(all); line.cut = line.other!.cut = true; line.close(); await run(6000); settled(all, 0, [0, 1, 2]); for (const p of others) expect(rosters(p).filter((r) => r !== 'roster 0,1,2'), `${who}`).toEqual([]); for (const p of all) p.s.close(); }
  });
  it('comes back as a guest of the new host when they were only away, whoever holds the name', async () => {
    const all = await h.room(), [a] = all; h.net.cut(a.browser, true); await run(20000); h.net.cut(a.browser, false); await run(15000); settled(all, 1, [0, 1, 2]); expect(names()).toHaveLength(1);
  });
  it('is not pushed out by somebody who only says so', async () => {
    const all = await h.room(), [a] = all, stranger = new (h.net.peerClass({ offline: false }))({ host: 'own' }); await run(50);
    for (const studio of ['0'.repeat(32), a.studio.room]) { const conn = stranger.connect(`midnight-movie-club-${a.s.code}`); await run(100); conn.send({ t: 'taken', studio }); await run(3000); }
    settled(all, 0, [0, 1, 2]);
  });
});

describe('a host who gives the room away', () => {
  it('stays in it, and nobody sees, hears or reads anything of the change', async () => {
    for (const up of [true, false]) {
      h = house(); h.studios.up = up; const all = await h.room(), [a, b, c] = all; await speak(all); b.s.startShare(stream('film')); await run(1000); fresh(all);
      a.s.giveHost(2); expect(await longestGap(all, 6000), `studio ${up}`).toBeLessThan(300); settled(all, 2, [0, 1, 2]); expect(all.map((p) => p.voiced), `studio ${up}`).toEqual([[], [], []]); expect(all.map(shown)).toEqual(['film', null, 'film']);
      for (const p of all) { expect(rosters(p)).toEqual(['roster 0,1,2']); expect(p.heard(/^(note|screen off|unshare|assigned)/)).toEqual([]); } for (const p of [a, b, c]) p.s.close();
    }
  });
  it('can be given it back, and it goes round as often as they like', async () => {
    const all = await h.room(), [a, b, c] = all; await speak(all); fresh(all); a.s.giveHost(2); await run(1500); c.s.giveHost(1); await run(1500); b.s.giveHost(0); await run(1500); settled(all, 0, [0, 1, 2]); expect(all.map((p) => p.voiced)).toEqual([[], [], []]); expect(names()).toHaveLength(1);
    const d = h.player('D', 5); d.s.join(a.s.code); await run(2000); settled([...all, d], 0, [0, 1, 2, 5]);
  });
  it('and then a new code, still keeps everybody in', async () => {
    const all = await h.room(), [a, b] = all; a.s.giveHost(1); await run(2000); const made = b.s.newCode(); await run(300); expect(await made).toBe(true); await run(2000); settled(all, 1, [0, 1, 2]); expect(new Set(all.map((p) => p.s.code)).size).toBe(1); b.s.close(); await run(2000); expect(a.roster).toEqual([0, 2]); expect(a.closed).toBe('');
  });
});

describe('a guest', () => {
  it('whose line drops for a moment stays in the others\' sight', async () => {
    const all = await h.room(), [a, b, c] = all; fresh(all); c.link().close(); await run(5000); settled(all, 0, [0, 1, 2]); for (const p of [a, b]) expect(rosters(p).filter((r) => r !== 'roster 0,1,2')).toEqual([]);
  });
  it('who leaves is gone at once', async () => { const [a, b, c] = await h.room(); c.s.close(); await run(100); expect([a.roster, b.roster]).toEqual([[0, 1], [0, 1]]); });
});
