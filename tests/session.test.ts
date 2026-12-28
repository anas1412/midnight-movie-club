import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeNet, FakePeer, FakeStudio, FakeStudios, type Browser, type FakeConn } from './fake-net';
import type { Session as SessionType, SessionEvents } from '../src/net/session';
import { emptyTable } from '../src/play/cards';
import { pickFree, PROTOCOL, type Reel } from '../src/net/protocol';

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

const { Session } = await import('../src/net/session');

const CAST = 9;

interface Player {
  name: string;
  s: SessionType;
  log: string[]; channel: number;
  closed: string;
  roster: number[];
  seen: Map<number, { at: number; x: number }>;
  asleep: boolean;
  browser: Browser;
  studio: FakeStudio;
  screen: unknown;
  voices: Map<number, unknown>;
  x: number;
  reel: Reel | null;
  peer(): FakePeer;
  link(): FakeConn;
}

let net: FakeNet;
let studios: FakeStudios;
let players: Player[];

function player(name: string, want: number): Player {
  const p = { name, log: [], channel: -1, closed: '', roster: [], seen: new Map(), asleep: false, browser: { offline: false }, studio: new FakeStudio(studios), reel: null, screen: null, voices: new Map(), x: want } as unknown as Player;
  const Peer = net.peerClass(p.browser);
  const ev: SessionEvents = {
    door: (taken, refused) => { p.log.push(`door ${taken.join(',')}${refused ? ' refused' : ''}`); p.s.pick(taken.includes(want) ? pickFree(taken, CAST) : want); },
    assigned: (i) => p.log.push(`assigned ${i}`),
    roster: (g) => { p.roster = [...g].sort((a, b) => a - b); p.log.push(`roster ${p.roster.join(',')}`); },
    state: (st) => p.seen.set(st.i, { at: Date.now(), x: st.x }),
    screen: (s) => { p.screen = s; }, voice: (i, s) => { if (s) p.voices.set(i, s); else p.voices.delete(i); }, show: (on) => { p.log.push(`show ${on}`); }, channel: (i) => { p.channel = i; }, swapped: (from, to) => { const v = p.voices.get(from); if (v) { p.voices.delete(from); p.voices.set(to, v); } }, chat: (by, text) => { p.log.push(`chat ${by} ${text}`); }, unshare: () => { p.log.push('unshare'); },
    arrived: (i) => p.s.tellReel(p.reel, [], i), reel: (r) => { p.reel = r; }, ask: (by, ask) => p.log.push(`ask ${by} ${ask.do}`), cue: (by, mark, ok) => p.log.push(`cue ${by} ${mark} ${ok}`), ownTime: () => p.log.push('own time'),
    changed: () => {},
    note: (t) => { if (t) p.log.push(`note ${t}`); },
    notes: (by, n) => { p.log.push(`played ${by} ${n.length}`); }, play: (by, move) => { p.log.push(`move ${by} ${move}`); }, table: (t) => { p.log.push(`table ${t.hand}`); }, closed: (why) => { p.closed = why; p.log.push(`closed ${why}`); },
  };
  const real = globalThis.setInterval;
  globalThis.setInterval = ((f: () => void, ms: number) => real(() => { if (!p.asleep) f(); }, ms)) as typeof setInterval;
  try { p.s = new Session(CAST, ev, () => Promise.resolve(Peer as never), p.studio); } finally { globalThis.setInterval = real; }
  p.s.callMe(name);
  real(() => { if (!p.asleep && p.s.me >= 0) p.s.sendState({ i: p.s.me, x: p.x, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 }); }, 66);
  const inner = p.s as unknown as { peer: FakePeer; links: Map<number, FakeConn> };
  p.peer = () => inner.peer;
  p.link = () => inner.links.get(-1)!;
  players.push(p);
  return p;
}

const run = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); };

async function room(): Promise<[Player, Player, Player]> {
  const a = player('A', 0), b = player('B', 1), c = player('C', 2);
  const code = await new Promise<string>((resolve, reject) => { a.s.host(0).then(resolve, reject); void run(100); });
  b.s.join(code);
  c.s.join(code);
  await run(2000);
  return [a, b, c];
}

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
  net = FakePeer.net = new FakeNet();
  studios = new FakeStudios();
  players = [];
  Object.assign(globalThis, { window: globalThis, addEventListener: () => {}, document: { addEventListener: () => {}, visibilityState: 'visible' } });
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

  it('turns everyone who comes in to the channel the host\'s television came on at', async () => {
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

  it('leaves the room to the next guest in line when its browser crashes, once the broker lets go of its name', async () => {
    const [a, b, c] = await room();
    const code = b.s.code;
    net.crash(a.peer());
    let took = -1;
    const start = Date.now();
    for (let t = 0; t < 120000 && took < 0; t += 1000) { await run(1000); if (b.s.isHost) took = Date.now() - start; }
    expect(took).toBeGreaterThan(net.linger);
    expect(took).toBeLessThan(net.linger + 15000);
    await run(15000);
    expect(b.s.code).toBe(code);
    settled([b, c], 1, [1, 2]);
    hearing([b, c]);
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
  it('about the television and the film is told to all, and to whoever comes later', async () => {
    const [a, b, c] = await room();
    b.s.setShow(true); await run(100); expect(c.log).not.toContain('show true');
    a.s.setShow(true); c.s.setChannel(6); await run(200);
    expect(b.log).toContain('show true'); expect(c.log).toContain('show true'); expect([a.channel, b.channel]).toEqual([6, 6]);
    const d = player('D', 3); d.s.join(a.s.code); await run(2000);
    expect(d.log).toContain('show true'); expect(d.channel).toBe(6);
  });
  it('about the cards goes to the host, and the table from the host alone', async () => {
    const [a, b, c] = await room(), table = { ...emptyTable(), hand: 4 };
    b.s.askPlay(2); a.s.askPlay(1); b.s.showTable({ ...table, hand: 9 }); await run(100);
    expect(news(a, 0, /^move/)).toEqual(['move 1 2']); expect(news(c, 0, /^(move|table)/)).toEqual([]);
    a.s.showTable(table, 1); await run(100); expect([b, c].map((p) => news(p, 0, /^table/))).toEqual([['table 4'], []]);
    a.s.showTable(table); await run(100); expect(news(c, 0, /^table/)).toEqual(['table 4']);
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
    expect([shown(a), shown(c)]).toEqual([null, null]); expect(b.log).toContain('unshare'); expect(b.studio.myFilm).toBeNull();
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
    b.s.endShare(); await run(300); expect(shown(a)).toBe('theirs'); a.s.endShare(); await run(500); expect(shown(a)).toBeNull(); expect(b.log).toContain('unshare');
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
  it('goes dark for all, and only whoever shared it is told that it stopped', async () => {
    const all = await room(), [a, b, c] = all; b.s.startShare(film); await run(1500); expect([a.screen, c.screen]).toEqual([film, film]);
    a.s.giveHost(2); await run(6000); settled(all, 2, [0, 1, 2]); expect(all.map((p) => p.screen)).toEqual([null, null, null]); expect(b.studio.myFilm).toBeNull();
    expect(all.map((p) => p.log.filter((l) => l === 'unshare').length)).toEqual([0, 1, 0]);
    b.s.startShare(film); await run(1500); expect([a.screen, c.screen]).toEqual([film, film]);
  });
});
describe('a name', () => {
  it('goes with whoever leaves, so that nobody later wears it', async () => { const [a, b, c] = await room(); b.s.close(); await run(1000); expect([a, c].map((p) => p.s.nameOf(1))).toEqual(['Guest', 'Guest']); });
  it('goes too when somebody does not come back after a change of host', async () => { const [a, b, c] = await room(); a.s.giveHost(1); net.cut(c.browser, true); await run(26000); expect([a, b].map((p) => p.s.nameOf(2))).toEqual(['Guest', 'Guest']); settled([a, b], 1, [0, 1]); });
});
