import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeNet, FakeStudios } from './fake-net';
import { CAST, house, run, type House, type Player } from './fake-room';
import { emptyTable } from '../src/play/cards';
import { emptyMatch } from '../src/play/legs';
import { emptySlots } from '../src/play/reels';
import { emptyWheel } from '../src/play/wheel';
import { emptySpread } from '../src/play/spread';
import { PROTOCOL, type Reel } from '../src/net/protocol';

vi.mock('../src/net/relay', () => ({ iceServers: () => Promise.resolve([]), hasRelay: () => false }));
vi.mock('../src/net/broker', async () => {
  const { FakePeer } = await import('./fake-net');
  const OWN = { name: 'own', options: { host: 'own' }, probe: null }, PUBLIC = { name: 'public', options: {}, probe: null };
  return {
    brokers: (first: { name: string } | null) => {
      const all = first?.name === 'public' ? [PUBLIC, OWN] : [OWN, PUBLIC];
      return Promise.resolve(all.filter((b) => FakePeer.net.up.has(b.name)));
    },
  };
});

let net: FakeNet;
let studios: FakeStudios;
let players: Player[];
let player: House['player'];
let room: House['room'];

function settled(list: Player[], host: number, roster: number[]): void {
  for (const p of list) {
    expect(p.closed, `${p.name} closed`).toBe('');
    expect(p.roster, `${p.name} roster`).toEqual(roster);
    expect(p.s.hostIndex, `${p.name} host`).toBe(host);
  }
}

function hearing(list: Player[]): void {
  const now = Date.now();
  for (const p of list) for (const q of list) if (p !== q) expect(now - (p.seen.get(q.s.me)?.at ?? 0), `${p.name} hears ${q.name}`).toBeLessThan(1000);
}

beforeEach(() => {
  vi.useFakeTimers();
  ({ net, studios, players, player, room } = house());
});

afterEach(() => {
  for (const p of players) p.s.close();
  vi.useRealTimers();
});

describe('the film everybody plays for themselves', () => {
  const reel: Reel = { clip: { id: 'a'.repeat(32), kind: 'youtube', ref: 'aqz-KE-bpKQ', title: 'A film', by: 1, from: 0 }, at: 0, t: 0, rate: 1, paused: false, hold: false, again: false, mark: 1, live: false, long: 0, run: -1, words: '', shifts: [] };

  it('is known to everyone, latecomers included, by one clock', async () => {
    const [a, b, c] = await room();
    a.reel = reel; a.s.tellReel(reel, []);
    await run(100);
    expect(b.reel).toEqual(reel); expect(c.reel).toEqual(reel);
    const d = player('D', 3);
    d.s.join(a.s.code);
    await run(2000);
    expect(d.reel).toEqual(reel);
    for (const p of [b, c, d]) { expect(p.s.clock.sure).toBe(true); expect(Math.abs(p.s.clock.offset)).toBeLessThan(2); }
  });

  it('is asked for through the host, who alone may say what is on', async () => {
    const [a, b, c] = await room();
    b.s.askHost({ do: 'pause' }); b.s.tellCue(4, true); b.s.tellReel(reel, []);
    await run(100);
    expect(a.log).toContain('ask 1 pause'); expect(a.log).toContain('cue 1 4 true');
    expect(c.reel).toBeNull();
  });

  it('keeps time by the new host once the old one has gone', async () => {
    const [a, b, c] = await room();
    b.log.length = 0;
    a.s.close();
    await run(30000);
    settled([b, c], 1, [1, 2]);
    expect(b.log).toContain('own time'); expect(b.s.clock.offset).toBe(0);
  });
});

describe('a room', () => {
  it('opens on our broker and lets two guests in, each as the guest they asked for', async () => {
    const [a, b, c] = await room();
    expect([a.s.me, b.s.me, c.s.me]).toEqual([0, 1, 2]);
    expect(a.s.isHost).toBe(true);
    expect(a.s.brokerName).toBe('own');
    expect(net.holder('own', `midnight-movie-club-${a.s.code}`)).toBe(a.peer());
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('opens on the public broker when ours does not answer, and guests find it there', async () => {
    net.up.delete('own');
    const [a, b, c] = await room();
    expect(a.s.brokerName).toBe('public');
    expect(b.s.brokerName).toBe('public');
    settled([a, b, c], 0, [0, 1, 2]);
  });

  it('turns everyone who comes in to the channel the host\'s gramophone came on at', async () => {
    const a = player('A', 0), b = player('B', 1), c = player('C', 2);
    a.s.setChannel(7); b.s.setChannel(3); c.s.setChannel(5);
    const code = await new Promise<string>((resolve, reject) => { a.s.host(0).then(resolve, reject); void run(100); });
    b.s.join(code);
    c.s.join(code);
    await run(2000);
    expect([b.channel, c.channel]).toEqual([7, 7]);
    expect(a.channel).toBe(-1);
  });

  it('is found on the public broker by a guest whose own broker does answer', async () => {
    net.up.delete('own');
    const a = player('A', 0);
    const code = await new Promise<string>((resolve) => { void a.s.host(0).then(resolve); void run(100); });
    net.up.add('own');
    const b = player('B', 1);
    b.s.join(code);
    await run(8000);
    expect(b.s.me).toBe(1);
    expect(b.s.brokerName).toBe('public');
  });
});

describe('the studio', () => {
  const stream = (name: string): MediaStream => ({ name }) as unknown as MediaStream;
  const speak = async (list: Player[]): Promise<void> => {
    for (const p of list) { p.s.setVoice({ ...stream(`${p.name} direct`), getAudioTracks: () => [] } as never); p.s.swapVoice(stream(`${p.name} studio`) as never); }
    await run(3000);
  };
  const heard = (p: Player): string[] => [...p.voices].sort(([a], [b]) => a - b).map(([, s]) => (s as { name: string }).name);
  const shown = (p: Player): string | null => (p.screen as { name: string } | null)?.name ?? null;

  it('carries every voice and the screen when everyone is in it, with no direct call at all', async () => {
    const [a, b, c] = await room();
    await speak([a, b, c]);
    expect(heard(a)).toEqual(['B studio', 'C studio']);
    expect(heard(b)).toEqual(['A studio', 'C studio']);
    b.s.startShare(stream('film'));
    await run(1000);
    expect([shown(a), shown(b), shown(c)]).toEqual(['film', null, 'film']);
    expect(net.calls.length).toBe(0);
    b.s.stopShare();
    await run(1000);
    expect([shown(a), shown(c)]).toEqual([null, null]);
  });
  it('is done without when the site has none: everything goes over direct links', async () => {
    studios.up = false;
    const [a, b, c] = await room();
    await speak([a, b, c]);
    expect(heard(a)).toEqual(['B direct', 'C direct']);
    expect(heard(c)).toEqual(['A direct', 'B direct']);
    b.s.startShare(stream('film'));
    await run(1000);
    expect([shown(a), shown(c)]).toEqual(['film', 'film']);
  });
  it('is made up for with direct links to the one guest who cannot get in', async () => {
    const a = player('A', 0), b = player('B', 1), c = player('C', 2);
    c.studio.barred = true;
    const code = await new Promise<string>((resolve) => { void a.s.host(0).then(resolve); void run(100); });
    b.s.join(code); c.s.join(code);
    await run(2000);
    await speak([a, b, c]);
    expect(heard(a)).toEqual(['B studio', 'C direct']);
    expect(heard(c)).toEqual(['A direct', 'B direct']);
    b.s.startShare(stream('film'));
    await run(1000);
    expect([shown(a), shown(c)]).toEqual(['film', 'film']);
    b.s.stopShare();
    await run(500);
    c.s.startShare(stream('other film'));
    await run(1000);
    expect([shown(a), shown(b)]).toEqual(['other film', 'other film']);
  });
  it('falls back to direct links in the middle of a film when it lets someone go', async () => {
    const [a, b, c] = await room();
    await speak([a, b, c]);
    a.s.startShare(stream('film'));
    await run(1000);
    expect(net.calls.length).toBe(0);
    b.studio.drop();
    await run(1000);
    expect([shown(b), shown(c)]).toEqual(['film', 'film']);
    expect(heard(b)).toEqual(['A direct', 'C direct']);
    expect(heard(a)).toEqual(['B direct', 'C studio']);
  });
  it('gives a latecomer the film already playing', async () => {
    const [a, , c] = await room();
    a.s.startShare(stream('film'));
    await run(500);
    const d = player('D', 3);
    d.s.join(a.s.code);
    await run(2500);
    expect([shown(c), shown(d)]).toEqual(['film', 'film']);
  });
  it('shows only the screen the host has named', async () => {
    const [a, b, c] = await room();
    a.s.setLock(true);
    await run(200);
    b.studio.sendFilm(stream('not invited'));
    await run(1000);
    expect([shown(a), shown(c)]).toEqual([null, null]);
  });
  it('passes the screen from one sharer to the next', async () => {
    const [a, b, c] = await room();
    a.s.startShare(stream('first'));
    await run(1000);
    b.s.startShare(stream('second'));
    await run(1000);
    expect([shown(a), shown(c)]).toEqual(['second', 'second']);
    expect(a.studio.myFilm).toBe(null);
    c.s.startShare(stream('third'));
    await run(1000);
    expect([shown(a), shown(b)]).toEqual(['third', 'third']);
    expect(b.studio.myFilm).toBe(null);
  });
  it('is the same one after the room changes hands, and follows someone to another guest', async () => {
    const [a, b, c] = await room(), den = a.studio.room;
    await speak([a, b, c]);
    a.s.giveHost(2);
    await run(6000);
    expect([a, b, c].map((p) => p.studio.room)).toEqual([den, den, den]);
    b.s.change(7);
    await run(500);
    expect(heard(a)).toEqual(['C studio', 'B studio']);
    expect(heard(c)).toEqual(['A studio', 'B studio']);
  });
  it('is gone back into by itself, and the film with it', async () => {
    const [a, b, c] = await room();
    await speak([a, b, c]);
    a.s.startShare(stream('film'));
    await run(1000);
    a.studio.drop();
    await run(1000);
    expect([shown(b), shown(c)]).toEqual(['film', 'film']);
    expect(heard(b)).toEqual(['A direct', 'C studio']);
    await run(16000);
    expect(a.studio.id).not.toBe('');
    expect([shown(b), shown(c)]).toEqual(['film', 'film']);
    expect(heard(b)).toEqual(['A studio', 'C studio']);
    expect(b.studio.wantFilm).toBe(a.studio.id);
  });
  it('is asked for no more than is played', async () => {
    const [a, b, c] = await room();
    a.s.startShare(stream('film'));
    await run(1000);
    expect(b.studio.wantFilm).toBe(a.studio.id);
    expect(a.studio.wantFilm).toBe(null);
    a.s.stopShare(); c.s.close();
    await run(1000);
    expect(b.studio.wantFilm).toBe(null);
    expect(b.studio.wantVoices).toEqual([a.studio.id]);
  });
  it('is left when the room is', async () => {
    const [, b] = await room();
    b.s.close();
    expect(b.studio.id).toBe('');
    expect(b.voices.size).toBe(0);
  });
});

describe('names', () => {
  const called = (p: Player): string[] => p.roster.map((i) => p.s.nameOf(i));

  it('are known to everyone, whoever came first', async () => {
    const list = await room();
    for (const p of list) expect(called(p), p.name).toEqual(['A', 'B', 'C']);
  });
  it('stay with the person when they change guest at the mirror', async () => {
    const list = await room();
    list[1].s.change(7);
    await run(500);
    for (const p of list) expect(p.s.nameOf(7), p.name).toBe('B');
    for (const p of list) expect(p.s.nameOf(1), p.name).toBe('Guest');
  });
  it('are still right after the room changes hands', async () => {
    const list = await room();
    list[0].s.giveHost(2);
    await run(6000);
    for (const p of list) expect(called(p), p.name).toEqual(['A', 'B', 'C']);
  });
});

describe('a guest whose link drops', () => {
  it('walks back in as the same guest, unseen by the others, when only its own side saw the link fail', async () => {
    const [a, b, c] = await room();
    const before = c.log.length;
    const l = b.link();
    l.cut = true; l.other!.cut = true;
    l.close();
    await run(3000);
    expect(b.s.me).toBe(1);
    expect(b.log).toContain('note Lost the room · getting back in');
    settled([a, b, c], 0, [0, 1, 2]);
    expect(c.log.slice(before).filter((l) => l.startsWith('roster') && l !== 'roster 0,1,2')).toEqual([]);
    hearing([a, b, c]);
  });

  it('walks back in as the same guest when both sides saw the link close', async () => {
    const [a, b, c] = await room();
    b.link().close();
    await run(3000);
    expect(b.s.me).toBe(1);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('walks back in as the same guest after its network was gone for 20 s', async () => {
    const [a, b, c] = await room();
    net.cut(b.browser, true);
    await run(20000);
    expect(a.roster).toEqual([0, 2]);
    net.cut(b.browser, false);
    await run(10000);
    expect(b.s.me).toBe(1);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('stays in the room when only its line to the broker drops, and mends that line', async () => {
    const [a, b, c] = await room();
    const peer = b.peer();
    peer.dropLine();
    await run(5000);
    expect(b.peer()).toBe(peer);
    expect(peer.disconnected).toBe(false);
    expect(b.log.filter((l) => l.startsWith('note'))).toEqual([]);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('is not thrown out by a broker error about someone else', async () => {
    const [a, b, c] = await room();
    b.peer().emit('error', { type: 'peer-unavailable' });
    b.peer().emit('error', { type: 'network' });
    await run(1000);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });
});

describe('a host who goes', () => {
  it('leaves the room to the next guest in line when it closes the page', async () => {
    const [a, b, c] = await room();
    a.s.close();
    await run(5000);
    expect(b.s.isHost).toBe(true);
    expect([b.s.me, c.s.me]).toEqual([1, 2]);
    expect(b.s.code).toBe(a.s.code || b.s.code);
    settled([b, c], 1, [1, 2]);
    hearing([b, c]);
  });

  it('leaves the room to the next guest in line soon after its browser crashes, long before the broker lets go of its name', async () => {
    const [a, b, c] = await room();
    const code = b.s.code;
    net.crash(a.peer()); a.asleep = true;
    let took = -1;
    const start = Date.now();
    for (let t = 0; t < 120000 && took < 0; t += 1000) { await run(1000); if (b.s.isHost) took = Date.now() - start; }
    expect(took).toBeLessThan(10000);
    await run(1000);
    settled([b, c], 1, [1, 2]);
    hearing([b, c]);
    await run(net.linger);
    expect(b.s.code).toBe(code);
    const d = player('D', 3);
    d.s.join(code);
    await run(2000);
    settled([b, c, d], 1, [1, 2, 3]);
  });

  it('hands the room to the guest it names, and walks back in as itself', async () => {
    const [a, b, c] = await room();
    a.s.giveHost(2);
    await run(6000);
    expect(c.s.isHost).toBe(true);
    expect([a.s.me, b.s.me, c.s.me]).toEqual([0, 1, 2]);
    settled([a, b, c], 2, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('walks back in as a guest when it was away so long that the room moved on without it', async () => {
    const [a, b, c] = await room();
    net.cut(a.browser, true);
    await run(20000);
    expect(b.s.isHost).toBe(true);
    net.cut(a.browser, false);
    await run(15000);
    expect(a.s.isHost).toBe(false);
    expect(a.s.me).toBe(0);
    settled([a, b, c], 1, [0, 1, 2]);
    hearing([a, b, c]);
  });
});

describe('a change of host', () => {
  const since = (p: Player, from: number): string[] => p.log.slice(from).filter((l) => l.startsWith('roster'));
  it('keeps everybody in the room for everybody while the room is handed over', async () => {
    const all = await room(), [a, b, c] = all, from = all.map((p) => p.log.length);
    a.s.giveHost(2);
    await run(20000);
    settled(all, 2, [0, 1, 2]);
    hearing(all);
    all.forEach((p, i) => { for (const l of since(p, from[i])) expect(l.split(' ')[1].split(',').sort().join(), p.name).toBe('0,1,2'); });
    expect([a, b, c].map((p) => p.s.nameOf(0))).toEqual(['A', 'A', 'A']);
  });
  it('lets only the host go when it leaves, and at once', async () => {
    const [a, b, c] = await room(), from = b.log.length;
    a.s.close();
    await run(100);
    expect(b.roster).toEqual([1, 2]); expect(c.roster).toEqual([1, 2]);
    await run(20000);
    settled([b, c], 1, [1, 2]);
    for (const l of since(b, from)) expect(l).toBe('roster 1,2');
  });
  it('lets go before long of somebody who does not come back', async () => {
    const [a, b, c] = await room();
    a.s.giveHost(1); net.cut(c.browser, true);
    await run(6000); expect(b.roster).toEqual([0, 1, 2]);
    await run(20000); expect(b.roster).toEqual([0, 1]); expect(a.roster).toEqual([0, 1]);
  });
});

describe('a tab that slept', () => {
  it('walks back in as the same guest when it wakes, after the host let it go', async () => {
    const [a, b, c] = await room();
    b.asleep = true;
    net.cut(b.browser, true);
    await run(60000);
    expect(a.roster).toEqual([0, 2]);
    b.asleep = false;
    net.cut(b.browser, false);
    await run(15000);
    expect(b.s.me).toBe(1);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('carries on without a fuss after a short sleep the others did not notice', async () => {
    const [a, b, c] = await room();
    b.asleep = true;
    await run(7000);
    b.asleep = false;
    await run(5000);
    expect(b.log.filter((l) => l.startsWith('note'))).toEqual([]);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });

  it('as host, keeps its room when it wakes and nobody took it over', async () => {
    const [a, b, c] = await room();
    a.asleep = true;
    await run(7000);
    a.asleep = false;
    await run(5000);
    expect(a.s.isHost).toBe(true);
    settled([a, b, c], 0, [0, 1, 2]);
    hearing([a, b, c]);
  });
});

describe('what is said in a room', () => {
  const news = (p: Player, from: number, what: RegExp): string[] => p.log.slice(from).filter((l) => what.test(l));
  it('reaches everyone else once, whoever says it, and never its own speaker', async () => {
    const all = await room(), from = all.map((p) => p.log.length);
    all.forEach((p) => { p.s.say(`hello from ${p.name}`); p.s.playNotes([[60, 1, 0]]); });
    await run(200);
    expect(all.map((p, i) => news(p, from[i], /^chat/).sort())).toEqual([
      ['chat 1 hello from B', 'chat 2 hello from C'], ['chat 0 hello from A', 'chat 2 hello from C'], ['chat 0 hello from A', 'chat 1 hello from B'],
    ]);
    expect(all.map((p, i) => news(p, from[i], /^played/).sort())).toEqual([['played 1 1', 'played 2 1'], ['played 0 1', 'played 2 1'], ['played 0 1', 'played 1 1']]);
  });
  it('is not believed when a guest says it in the name of another', async () => {
    const [a, b, c] = await room(), from = [a, c].map((p) => p.log.length);
    for (const m of [{ t: 'chat', by: 2, text: 'not me' }, { t: 'notes', by: 2, n: [[60, 1, 0]] }, { t: 'swap', from: 2, to: 5 }, { t: 'state', s: { i: 2, x: 99, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 } }, { t: 'media', by: 2, id: '' }, { t: 'share', on: true, by: 2 }, { t: 'leave', i: 2 }, { t: 'lock', on: true }]) b.link().send(m);
    await run(500);
    for (const [p, at] of [[a, from[0]], [c, from[1]]] as const) expect(news(p, at, /^(chat|played|roster|table)/), p.name).toEqual([]);
    expect(c.s.me).toBe(2); expect(a.seen.get(2)!.x).toBe(2); expect(a.s.locked).toBe(false);
    settled([a, b, c], 0, [0, 1, 2]);
  });
  it('about the gramophone and the film is told to all, and to whoever comes later', async () => {
    const [a, b, c] = await room();
    b.s.setShow(true); await run(100); expect(c.log).not.toContain('show true');
    a.s.setShow(true); c.s.setChannel(6); await run(200);
    expect(b.log).toContain('show true'); expect(c.log).toContain('show true'); expect([a.channel, b.channel]).toEqual([6, 6]);
    const d = player('D', 3); d.s.join(a.s.code); await run(2000);
    expect(d.log).toContain('show true'); expect(d.channel).toBe(6);
  });
  it('about the cards goes from any player to everybody else at once, and who sits there from the host alone', async () => {
    const [a, b, c] = await room(), table = { ...emptyTable(), hand: 4 };
    b.s.tellDealt({ v: 2, rest: null, table }); await run(100); a.s.tellDealt({ v: 3, rest: 5000, table }); b.s.showTable({ ...table, hand: 9 }); await run(100);
    expect([a, b, c].map((p) => news(p, 0, /^(dealt|table)/))).toEqual([['dealt 2'], ['dealt 3'], ['dealt 2', 'dealt 3']]);
    a.s.showTable(table, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^table/))).toEqual([['table 4'], []]);
    a.s.showTable(table); await run(100); expect(news(c, 0, /^table/)).toEqual(['table 4']);
  });
  it('about the darts goes to the host, and the slate from the host alone', async () => {
    const [a, b, c] = await room(), match = { ...emptyMatch(), serial: 4 };
    b.s.askDarts(1, 30, -20); a.s.askDarts(1, 2, 2); b.s.showDarts({ ...match, serial: 9 }); await run(100); expect(news(a, 0, /^dart /)).toEqual(['dart 1 1 30 -20']); expect(news(c, 0, /^darts? /)).toEqual([]);
    a.s.showDarts(match, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^darts /))).toEqual([['darts 4'], []]); a.s.showDarts(match); await run(100); expect(news(c, 0, /^darts /)).toEqual(['darts 4']);
  });
  it('about the wheel goes to the host, and the wheel from the host alone', async () => {
    const [a, b, c] = await room(), wheel = { ...emptyWheel(), spin: 4 };
    b.s.askBet(1, 30); a.s.askBet(1, 2); b.s.showWheel({ ...wheel, spin: 9 }); await run(100); expect(news(a, 0, /^bet/)).toEqual(['bet 1 1 30']); expect(news(c, 0, /^(bet|wheel)/)).toEqual([]);
    a.s.showWheel(wheel, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^wheel/))).toEqual([['wheel 4'], []]); a.s.showWheel(wheel); await run(100); expect(news(c, 0, /^wheel/)).toEqual(['wheel 4']);
  });
  it('about the slot machine goes to the host, and the reels from the host alone', async () => {
    const [a, b, c] = await room(), slots = { ...emptySlots(), pull: 4 };
    b.s.askPull(1, 1, 2); a.s.askPull(0, 1, 1); b.s.showSlots(0, { ...slots, pull: 9 }); await run(100); expect(news(a, 0, /^(pull|slots)/)).toEqual(['pull 1 1 1 2']); expect(news(c, 0, /^(pull|slots)/)).toEqual([]);
    a.s.showSlots(1, slots, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^slots/))).toEqual([['slots 1 4'], []]); a.s.showSlots(0, slots); await run(100); expect(news(c, 0, /^slots/)).toEqual(['slots 0 4']);
  });
  it('about the drinks table goes to the host, and what lies there from the host alone', async () => {
    const [a, b, c] = await room(), spread = { ...emptySpread(), last: 4 };
    b.s.askLay({ what: 'glass', which: 2, left: 0.5 }); c.s.askLift(3); a.s.askLift(1); b.s.showSpread({ ...spread, last: 9 }); b.link().send({ t: 'lay', dish: { what: 'glass', which: 2, left: 7 } }); await run(100);
    expect(news(a, 0, /^(lay|lift)/).sort()).toEqual(['lay 1 glass 2 0.5', 'lift 2 3']); expect(news(b, 0, /^(lay|lift)/)).toEqual([]); expect(news(c, 0, /^(lay|lift|spread)/)).toEqual([]);
    a.s.showSpread(spread, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^spread/))).toEqual([['spread 4'], []]);
    a.s.showSpread(spread); await run(100); expect(news(c, 0, /^spread/)).toEqual(['spread 4']);
  });
  it('about the fish goes to the host, and who fed them from the host alone', async () => {
    const [a, b, c] = await room();
    b.s.askFeed(); a.s.askFeed(); b.s.showFed(2); await run(100); expect(news(a, 0, /^fe?e?d /)).toEqual(['feed 1']); expect(news(c, 0, /^fe?e?d /)).toEqual([]);
    a.s.showFed(1); await run(100); expect([b, c].map((p) => news(p, 0, /^fed/))).toEqual([['fed 1'], ['fed 1']]);
  });
});

describe('who may show their screen', () => {
  const stream = (name: string): MediaStream => ({ name }) as unknown as MediaStream;
  const shown = (p: Player): string | null => (p.screen as { name: string } | null)?.name ?? null;
  it('is everyone, until the host locks it, which also ends a guest\'s', async () => {
    const [a, b, c] = await room();
    b.s.setLock(true); expect(b.s.locked).toBe(false);
    b.s.startShare(stream('film')); await run(1500); expect([shown(a), shown(c)]).toEqual(['film', 'film']);
    a.s.setLock(true); await run(500);
    expect([shown(a), shown(c)]).toEqual([null, null]); expect(b.heard(/^unshare/)).toEqual(['unshare host']); expect(b.studio.myFilm).toBeNull();
    expect([a, b, c].map((p) => p.s.mayShare)).toEqual([true, false, false]);
    b.s.startShare(stream('again')); b.link().send({ t: 'share', on: true, by: 1 }); await run(1000); expect([shown(a), shown(c)]).toEqual([null, null]);
    const d = player('D', 3); d.s.join(a.s.code); await run(2000); expect(d.s.mayShare).toBe(false);
    a.s.setLock(false); await run(200); expect(b.s.mayShare).toBe(true);
  });
  it('leaves a host\'s own screen on when it is locked, and stops only a guest\'s when asked', async () => {
    const [a, b] = await room();
    a.s.startShare(stream('film')); await run(1000); a.s.setLock(true); a.s.endShare(); await run(500); expect(shown(b)).toBe('film');
    a.s.stopShare(); await run(500); expect(shown(b)).toBeNull(); expect(a.studio.myFilm).toBeNull();
    a.s.setLock(false); await run(200); b.s.startShare(stream('theirs')); await run(1000); expect(shown(a)).toBe('theirs');
    b.s.endShare(); await run(300); expect(shown(a)).toBe('theirs'); a.s.endShare(); await run(500); expect(shown(a)).toBeNull(); expect(b.heard(/^unshare/)).toEqual(['unshare host']);
  });
  it('goes dark for everybody when the one showing leaves', async () => {
    const [a, b, c] = await room();
    b.s.startShare(stream('film')); await run(1500); b.s.close(); await run(1000);
    expect([shown(a), shown(c)]).toEqual([null, null]);
  });
});

describe('the door', () => {
  it('says so when there is no such room, no way to it, or no server at all', async () => {
    const [a] = await room(), b = player('B2', 4), c = player('C2', 5), d = player('D2', 6);
    b.s.join('ZZZZ'); await run(15000); expect(b.closed).toBe('There is no room ZZZZ'); expect(b.s.online).toBe(false);
    a.peer().crashed = true; c.s.join(a.s.code); await run(30000); expect(c.closed).toContain('Nobody answered');
    net.up.clear(); d.s.join(a.s.code); await run(9000); expect(d.closed).toContain('Could not reach the connection server');
  });
  it('is shut when the house is full', async () => {
    const a = player('H', 0), code = await new Promise<string>((resolve) => { void a.s.host(0).then(resolve); void run(100); });
    for (let i = 1; i < CAST; i++) player(`G${i}`, i).s.join(code);
    await run(5000); expect(a.roster).toHaveLength(CAST);
    const late = player('L', 3); late.s.join(code); await run(3000);
    expect(late.closed).toBe('The house is full'); expect(a.roster).toHaveLength(CAST);
  });
  it('gives a guest who is taken to nobody else, and lets them choose again', async () => {
    const [a, b] = await room(), late = player('L', 5); late.s.join(a.s.code);
    for (let t = 0; t < 2000 && !late.log.some((l) => l.startsWith('door')); t += 5) await run(5);
    late.link().send({ t: 'pick', v: PROTOCOL, i: 1, k: 'somebody-else-entirely', name: 'Thief' }); await run(500);
    expect(a.s.nameOf(1)).toBe('B'); expect(b.s.me).toBe(1);
  });
  it('turns away a game of another version, and tells it why', async () => {
    const [a] = await room(), Raw = net.peerClass({ offline: false }), peer = new Raw({ host: 'own' }); await run(50);
    const conn = peer.connect(`midnight-movie-club-${a.s.code}`), heard: { t: string }[] = []; conn.on('data', (d) => heard.push(d as { t: string })); await run(100);
    conn.send({ t: 'pick', v: PROTOCOL - 1, i: 5, k: 'k'.repeat(20), name: 'Old' }); await run(100);
    expect(heard.map((m) => m.t)).toEqual(['hello', 'mismatch']); expect(a.roster).toEqual([0, 1, 2]);
  });
  it('tells the others who comes and goes while they are still choosing', async () => {
    const [a, , c] = await room(), late = player('L', 5); late.s.pick = () => {};
    late.s.join(a.s.code); await run(1000); expect(late.log.at(-1)).toBe('door 0,1,2'); expect(late.s.me).toBe(-1);
    c.s.close(); await run(500); expect(late.log.at(-1)).toBe('door 0,1');
    a.s.close(); await run(1000); expect(late.closed).not.toBe('');
  });
});

describe('changing guest', () => {
  it('is refused for one who is taken or does not exist, and then changes nothing', async () => {
    const all = await room(), [a, b] = all;
    b.s.change(2); b.s.change(CAST); a.s.change(1); await run(500);
    expect(all.map((p) => p.s.me)).toEqual([0, 1, 2]); settled(all, 0, [0, 1, 2]);
  });
  it('takes the host\'s chair along with the host', async () => {
    const all = await room(); all[0].s.change(8); await run(500);
    expect(all.map((p) => p.s.me)).toEqual([8, 1, 2]); settled(all, 8, [1, 2, 8]); await run(3000); hearing(all);
  });
});

describe('leaving', () => {
  it('leaves nothing behind: no name, room, seat or line', async () => {
    const [a, b, c] = await room(), peer = b.peer(); b.s.close(); await run(1000);
    expect({ me: b.s.me, host: b.s.hostIndex, online: b.s.online, isHost: b.s.isHost, locked: b.s.locked }).toEqual({ me: -1, host: -1, online: false, isHost: false, locked: false });
    expect(peer.destroyed).toBe(true); expect(b.s.nameOf(0)).toBe('Guest'); settled([a, c], 0, [0, 2]);
    const from = a.log.length; b.s.say('still here?'); b.s.sendState({ i: 1, x: 5, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 }); await run(500); expect(a.log.slice(from)).toEqual([]);
  });
});

describe('a guest who is choosing', () => {
  it('is told to refresh when the host never answers their choice', async () => {
    const [a] = await room(), late = player('L', 5), { pick } = late.s; late.s.pick = () => {}; late.s.join(a.s.code); await run(1000); a.asleep = true; a.peer().conns.forEach((c) => { c.cut = true; }); pick.call(late.s, 5); await run(9000); expect(late.closed).toContain('different version');
  });
});
describe('everybody\'s voice', () => {
  it('stops for a guest who leaves, and for the others of that guest', async () => {
    studios.up = false; const all = await room(), [a, b, c] = all; for (const p of all) p.s.setVoice({ name: p.name, getAudioTracks: () => [] } as never); await run(3000); expect(all.map((p) => [...p.voices.keys()].sort())).toEqual([[1, 2], [0, 2], [0, 1]]);
    b.s.close(); await run(1000); expect(b.voices.size).toBe(0); expect([[...a.voices.keys()], [...c.voices.keys()]]).toEqual([[2], [0]]);
  });
});
describe('a screen shared while the host changes', () => {
  const film = { name: 'film' } as unknown as MediaStream;
  it('is on every screen again once the new host is there, without whoever shares it doing anything', async () => {
    const all = await room(), [a, b, c] = all; b.s.startShare(film); await run(1500); expect([a.screen, c.screen]).toEqual([film, film]);
    const sent: unknown[] = [], send = b.studio.sendFilm.bind(b.studio); b.studio.sendFilm = (s) => { sent.push(s); send(s); };
    a.s.giveHost(2); await run(6000); settled(all, 2, [0, 1, 2]); expect(all.map((p) => p.screen)).toEqual([film, null, film]); expect(new Set(sent)).toEqual(new Set([film])); expect(b.studio.myFilm).toBe(film);
    expect(all.map((p) => p.heard(/^unshare/))).toEqual([[], [], []]);
    b.s.stopShare(); await run(500); expect(all.map((p) => p.screen)).toEqual([null, null, null]); expect(b.studio.myFilm).toBeNull();
  });
});
describe('a name', () => {
  it('goes with whoever leaves, so that nobody later wears it', async () => { const [a, b, c] = await room(); b.s.close(); await run(1000); expect([a, c].map((p) => p.s.nameOf(1))).toEqual(['Guest', 'Guest']); });
  it('goes too when somebody does not come back after a change of host', async () => { const [a, b, c] = await room(); a.s.giveHost(1); net.cut(c.browser, true); await run(26000); expect([a, b].map((p) => p.s.nameOf(2))).toEqual(['Guest', 'Guest']); settled([a, b], 1, [0, 1]); });
});
