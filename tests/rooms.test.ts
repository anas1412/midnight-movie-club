import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePeer, type FakeCall } from './fake-net';
import { PROTOCOL } from '../src/net/protocol';
import { CAST, house, run, type House, type Player } from './fake-room';

const visits: string[] = [];
vi.mock('../src/net/visits', () => ({ reportVisit: (what: string, code: string, host: boolean) => { visits.push(`${what} ${code} ${host}`); } }));
vi.mock('../src/net/relay', () => ({ iceServers: () => Promise.resolve([]), hasRelay: () => false }));
vi.mock('../src/net/broker', async () => {
  const { FakePeer } = await import('./fake-net');
  const OWN = { name: 'own', options: { host: 'own' }, probe: null }, PUBLIC = { name: 'public', options: {}, probe: null };
  return { brokers: (first: { name: string } | null) => Promise.resolve((first?.name === 'public' ? [PUBLIC, OWN] : [OWN, PUBLIC]).filter((b) => FakePeer.net.up.has(b.name))) };
});
const { Session } = await import('../src/net/session');

let h: House;
beforeEach(() => { vi.useFakeTimers(); visits.length = 0; h = house(); });
afterEach(() => { for (const p of h.players) p.s.close(); vi.useRealTimers(); });

const settled = (list: Player[], host: number, roster: number[]): void => {
  for (const p of list) expect({ closed: p.closed, note: p.note, roster: p.roster, host: p.s.hostIndex, isHost: p.s.isHost }, p.name).toEqual({ closed: '', note: '', roster, host, isHost: p.s.me === host });
};
const stream = (name: string): MediaStream => ({ name }) as unknown as MediaStream;
const shown = (p: Player): string | null => (p.screen as { name: string } | null)?.name ?? null;
const mouth = (name: string): never => ({ name, getAudioTracks: () => [] }) as never;
const speak = async (list: Player[]): Promise<void> => { for (const p of list) p.s.setVoice(mouth(p.name)); await run(3000); };
const heard = (p: Player): string[] => [...p.voices].sort(([a], [b]) => a - b).map(([i, s]) => `${i} ${(s as { name: string }).name}`);
const open = (kind: 'voice' | 'film'): FakeCall[] => h.net.calls.filter((c) => c.other && ((c.metadata as { kind?: string } | undefined)?.kind === 'voice') === (kind === 'voice'));

describe('opening a room', () => {
  it('takes another code when the first is somebody else\'s, and gives up after three', async () => {
    const a = h.player('A', 0), names = h.net.names.get('own')!, has = names.get.bind(names), tried = new Set<string>(); let free = 2;
    names.get = (id) => { if (!id.startsWith('midnight') || has(id)) return has(id); tried.add(id); return tried.size < free ? ({} as FakePeer) : undefined; };
    const code = await h.open(a); expect(tried.size).toBe(2); expect([...tried].at(-1)).toContain(code); expect(a.s.code).toBe(code); expect(a.s.isHost).toBe(true); expect(a.s.me).toBe(0);
    const b = h.player('B', 1); tried.clear(); free = 99; await expect(h.open(b)).rejects.toThrow('Could not find a free room code'); expect(b.s.online).toBe(false); expect(b.s.me).toBe(-1); expect(tried.size).toBe(3);
  });
  it('says so when no server can be reached, and leaves nothing half open', async () => {
    h.net.up.clear(); const a = h.player('A', 0); await expect(h.open(a)).rejects.toThrow('Could not reach the connection server'); expect([a.s.online, a.s.isHost, a.s.me]).toEqual([false, false, -1]);
  });
  it('tries the next server when one takes the call and never answers', async () => {
    h.net.silent.add('own'); const a = h.player('A', 0), said = a.s.host(0); await run(7900); expect(a.s.online).toBe(false); await run(300); await said; expect(a.s.brokerName).toBe('public'); expect(h.net.peers.filter((p) => !p.destroyed)).toHaveLength(1);
  });
  it('is called off by leaving in the middle of it', async () => {
    const a = h.player('A', 0), said = expect(a.s.host(0)).rejects.toThrow('Cancelled'); await run(5); a.s.close(); await run(1000); await said; expect(a.s.online).toBe(false); expect(h.net.peers.every((p) => p.destroyed)).toBe(true); expect(a.closed).toBe('');
  });
  it('cannot be done when the part that connects does not load', async () => {
    const s = new Session(CAST, new Proxy({}, { get: () => () => {} }) as never, () => Promise.reject(new Error('offline')), h.player('X', 0).studio), said = expect(s.host(0)).rejects.toThrow('Could not reach the connection server'); await run(100); await said;
  });
});

describe('coming in', () => {
  it('gives one guest to one person when two want it at the same moment, and lets both in', async () => {
    const a = h.player('A', 0), b = h.player('B', 5), c = h.player('C', 5), code = await h.open(a); b.s.join(code); c.s.join(code); await run(3000);
    expect(new Set([b.s.me, c.s.me]).size).toBe(2); expect([b.s.me, c.s.me]).toContain(5); expect([...b.heard(/refused/), ...c.heard(/refused/)]).toHaveLength(1); settled([a, b, c], 0, [0, b.s.me, c.s.me].sort());
  });
  it('is called off by leaving, with not a word and no line left behind', async () => {
    const a = h.player('A', 0), b = h.player('B', 1), code = await h.open(a); b.s.join(code); await run(15); b.s.close(); await run(20000);
    expect(b.closed).toBe(''); expect(b.s.online).toBe(false); expect(a.roster).toEqual([0]); expect(h.net.peers.filter((p) => !p.destroyed)).toHaveLength(1);
  });
  it('to another room forgets the first one', async () => {
    const a = h.player('A', 0), z = h.player('Z', 0), b = h.player('B', 1), one = await h.open(a), two = await h.open(z); b.s.join(one); b.s.close(); b.s.join(two); await run(2000); expect(a.roster).toEqual([0]); expect(z.roster).toEqual([0, 1]); expect(b.s.code).toBe(two);
  });
  it('is announced once to the host, and to nobody as their own coming', async () => { const [a, b, c] = await h.room(); expect(a.heard(/^arrived/)).toEqual(['arrived 1', 'arrived 2']); expect([...b.heard(/^arrived/), ...c.heard(/^arrived/)]).toEqual([]); });
  it('does not fail on nonsense, from either side', async () => {
    const all = await h.room(), [a, b] = all, junk = [null, 7, 'x', {}, { t: 'nothing' }, { t: 'state' }, { t: 'pick' }, { t: 'swap', from: 1, to: 'x' }, { t: 'welcome' }];
    for (const j of junk) { b.link().send(j); b.link().other!.send(j); } await run(1000); settled(all, 0, [0, 1, 2]); expect(a.s.me).toBe(0);
  });
  it('knows somebody without a name as Guest', async () => { const a = h.player('A', 0), b = h.player('B', 1), code = await h.open(a); b.s.callMe('   '); b.s.join(code); await run(2000); expect(a.s.nameOf(1)).toBe('Guest'); expect(b.s.nameOf(1)).toBe('Guest'); expect(b.s.nameOf(0)).toBe('A'); expect(a.s.nameOf(7)).toBe('Guest'); });
});

describe('alone in the house', () => {
  it('may share and is in no room, and what is done there reaches nobody', () => { const p = h.player('A', 0); expect([p.s.online, p.s.mayShare, p.s.isHost, p.s.brokerName]).toEqual([false, true, false, '']); p.s.startShare(stream('film')); p.s.stopShare(); p.s.setLock(true); p.s.setShow(true); p.s.giveHost(1); p.s.change(4); p.s.close(); expect(p.log.filter((l) => l !== 'own time')).toEqual([]); expect(p.s.locked).toBe(false); });
});

describe('telling only what is new', () => {
  it('says a lock and a show once, however often they are set', async () => {
    const [a, b] = await h.room(), from = b.log.length, mine = a.log.length; a.s.setLock(true); a.s.setLock(true); a.s.setShow(true); a.s.setShow(true); await run(200); expect(b.log.slice(from)).toEqual(['changed', 'show true']); expect(a.log.slice(mine)).toEqual(['changed']); a.s.setShow(false); await run(100); expect(b.log.at(-1)).toBe('show false');
  });
  it('tells one guest alone what is meant for one', async () => { const [a, b, c] = await h.room(), reel = { clip: { id: 'a'.repeat(32), kind: 'youtube', ref: 'aqz-KE-bpKQ', title: 'A film', by: 1, from: 0 }, at: 0, t: 0, rate: 1, paused: false, hold: false, again: false, mark: 1, live: false, long: 0, run: -1, words: '', shifts: [] } as never; a.s.tellReel(reel, [], 2); a.s.tellReel(reel, [], 7); await run(100); expect(b.reel).toBeNull(); expect(c.reel).toEqual(reel); });
});

describe('the list of visits', () => {
  it('has each person once for each room, in and out, and not again when the host changes', async () => {
    const [a, b, c] = await h.room(), { code } = a.s; expect(visits.sort()).toEqual([`join ${code} false`, `join ${code} false`, `join ${code} true`]); visits.length = 0;
    a.s.giveHost(2); await run(6000); settled([a, b, c], 2, [0, 1, 2]); expect(visits).toEqual([]); b.s.close(); b.s.close(); expect(visits).toEqual([`leave ${code} false`]);
  });
});

describe('the page', () => {
  it('leaves the room when it is closed, and mends its line the moment the network is back or somebody looks at it', async () => {
    const [a, b, c] = await h.room();
    for (const event of ['online', 'visibilitychange', 'resume']) { b.asleep = true; b.peer().dropLine(); b.happens(event); await run(50); expect(b.peer().open, event).toBe(true); b.asleep = false; }
    c.happens('pagehide'); await run(500); expect(a.roster).toEqual([0, 1]); expect(c.s.online).toBe(false);
  });
});

describe('changing guest', () => {
  it('is told to those still at the door, and answered to whoever may not', async () => {
    const [a, b, c] = await h.room(), late = h.player('L', 5); late.s.pick = () => {}; late.s.join(a.s.code); await run(1000); b.s.change(7); await run(200); expect(late.log.at(-1)).toMatch(/^door (0,2,7|0,7,2|2,0,7)$/);
    const said = [a, b, c].map((p) => p.log.length); b.s.change(2); a.s.change(7); a.s.change(0); await run(200); expect(b.log.slice(said[1])).toEqual(['swapped 7 7']); expect(a.log.slice(said[0])).toEqual(['swapped 0 0', 'swapped 0 0']); expect(c.log.slice(said[2])).toEqual([]);
  });
  it('keeps the screen and the voice of whoever does it, over direct lines too', async () => {
    for (const up of [true, false]) {
      h = house(); h.studios.up = up; const [a, b, c] = await h.room(); await speak([a, b, c]); b.s.startShare(stream('film')); await run(2000); b.s.change(7); await run(2500); expect([shown(a), shown(c)], `studio ${up}`).toEqual(['film', 'film']); if (!up) expect([heard(a), heard(c)]).toEqual([['2 C', '7 B'], ['0 A', '7 B']]);
      b.s.stopShare(); await run(500); expect([shown(a), shown(c)], `studio ${up}`).toEqual([null, null]); b.s.close(); await run(500); expect(a.roster).toEqual([0, 2]); a.s.close(); c.s.close();
    }
  });
});

describe('a room without the studio', () => {
  beforeEach(() => { h.studios.up = false; });
  it('joins each two people by one voice line, and mends or ends it with them', async () => {
    const [a, b, c] = await h.room(); await speak([a, b, c]); expect([a, b, c].map(heard)).toEqual([['1 B', '2 C'], ['0 A', '2 C'], ['0 A', '1 B']]); expect(open('voice')).toHaveLength(3);
    await run(20000); expect(open('voice')).toHaveLength(3); c.s.close(); await run(1000); expect(open('voice')).toHaveLength(1); expect([a, b].map(heard)).toEqual([['1 B'], ['0 A']]);
    const d = h.player('D', 4); d.s.setVoice(mouth('D')); d.s.join(a.s.code); await run(3000); expect(heard(d)).toEqual(['0 A', '1 B']); expect(heard(a)).toEqual(['1 B', '4 D']);
  });
  it('changes the microphone on the lines there are', async () => {
    const [a, b, c] = await h.room(); await speak([a, b, c]); const got: string[] = [], inner = (a.s as unknown as { voices: Map<number, { peerConnection: unknown }> }).voices; for (const [i, call] of inner) call.peerConnection = { getSenders: () => [{ track: { kind: 'video' }, replaceTrack: () => got.push('wrong') }, { track: { kind: 'audio' }, replaceTrack: (t: string) => got.push(`${i} ${t}`) }] };
    a.s.swapVoice('new' as never); expect(got.sort()).toEqual(['1 new', '2 new']); expect(a.studio.myVoice).toBe('new');
  });
  it('turns away a voice from somebody it does not know, or who says they are another', async () => {
    const [a, b, c] = await h.room(); await speak([a, b, c]); const stranger = new (h.net.peerClass({ offline: false }))({ host: 'own' }); await run(50);
    const calls = [stranger.call(a.peer().id, stream('stranger'), { metadata: { kind: 'voice', from: 1 } }), b.peer().call(a.peer().id, stream('trick'), { metadata: { kind: 'voice', from: 2 } }), stranger.call(a.peer().id, stream('stranger'), { metadata: { kind: 'voice' } })]; await run(6000);
    expect(heard(a)).toEqual(['1 B', '2 C']); expect(calls.map((x) => x.other)).toEqual([null, null, null]);
  });
  it('passes a guest\'s screen on by the host, to latecomers too, and ends every line with it', async () => {
    const [a, b, c] = await h.room(); b.s.startShare(stream('film')); await run(15000); expect([shown(a), shown(b), shown(c)]).toEqual(['film', null, 'film']); expect(open('film')).toHaveLength(2);
    const d = h.player('D', 4); d.s.join(a.s.code); await run(15000); expect(shown(d)).toBe('film'); expect(open('film')).toHaveLength(3); c.s.close(); await run(1000); expect(open('film')).toHaveLength(2);
    b.s.stopShare(); await run(1000); expect([shown(a), shown(d)]).toEqual([null, null]); expect(open('film')).toHaveLength(0);
  });
  it('shows the last one to share, whoever shared before', async () => {
    const [a, b, c] = await h.room(); a.s.startShare(stream('first')); await run(15000); expect([shown(b), shown(c)]).toEqual(['first', 'first']); b.s.startShare(stream('second')); await run(2000); expect([shown(a), shown(c)]).toEqual(['second', 'second']);
    c.s.startShare(stream('third')); await run(2000); expect([shown(a), shown(b)]).toEqual(['third', 'third']); expect(open('film')).toHaveLength(2); a.s.startShare(stream('fourth')); await run(2000); expect([shown(b), shown(c)]).toEqual(['fourth', 'fourth']);
  });
  it('takes no picture from a stranger, nor from anyone while sharing is locked', async () => {
    const [a, b, c] = await h.room(), stranger = new (h.net.peerClass({ offline: false }))({ host: 'own' }); await run(50); const name = `midnight-movie-club-${a.s.code}`, one = stranger.call(name, stream('rude')), two = b.peer().call(c.peer().id, stream('rude')); a.s.setLock(true); await run(100); const three = b.peer().call(name, stream('rude')); await run(500);
    expect([shown(a), shown(b), shown(c)]).toEqual([null, null, null]); expect([one, two, three].map((x) => x.other)).toEqual([null, null, null]);
  });
});

describe('a slow studio', () => {
  it('is waited for a little before anything goes over direct lines, and then no longer', async () => {
    const slow = (p: Player): void => { p.studio.enter = () => new Promise(() => {}); }, [a, b] = [h.player('A', 0), h.player('B', 1)]; slow(b); const code = await h.open(a); a.s.setVoice(mouth('A')); b.s.setVoice(mouth('B')); b.s.join(code); await run(9000); expect([heard(a), heard(b)]).toEqual([[], []]); await run(7000); expect([heard(a), heard(b)]).toEqual([['1 B'], ['0 A']]);
  });
  it('that lets them in late takes over from the direct lines', async () => {
    let let_in = (): void => {}; const [a, b] = [h.player('A', 0), h.player('B', 1)], enter = b.studio.enter.bind(b.studio); b.studio.enter = async (room) => { await new Promise<void>((r) => { let_in = r; }); return enter(room); };
    const code = await h.open(a); for (const p of [a, b]) { p.s.setVoice(mouth(`${p.name} direct`)); p.s.swapVoice({ name: `${p.name} studio` } as never); } b.s.join(code); await run(16000); expect([heard(a), heard(b)]).toEqual([['1 B direct'], ['0 A direct']]); let_in(); await run(3000); expect([heard(a), heard(b)]).toEqual([['1 B studio'], ['0 A studio']]); expect(open('voice')).toHaveLength(0);
  });
});

describe('the way back', () => {
  it('goes to the one the host had named, even when it goes before it has handed over', async () => {
    const [a, b, c] = await h.room(); a.s.giveHost(2); await run(50); h.net.crash(a.peer()); a.asleep = true; for (const p of [b, c]) p.link().close(); h.net.names.get('own')!.delete(`midnight-movie-club-${b.s.code}`); await run(15000); expect(c.s.isHost).toBe(true); expect([b.s.me, c.s.me]).toEqual([1, 2]);
  });
  it('is not taken for a host named who is not there, or is the host already', async () => { const all = await h.room(), [a, b] = all, from = b.log.length; a.s.giveHost(0); a.s.giveHost(6); b.s.giveHost(2); await run(3000); expect(b.log.slice(from)).toEqual([]); settled(all, 0, [0, 1, 2]); });
  it('tells what is happening while it lasts, and stays in the room meanwhile', async () => {
    const [a, b, c] = await h.room(); a.s.giveHost(2); await run(420); expect([a.note, a.s.online, a.s.me]).toEqual(['Changing host', true, 0]); await run(8000); settled([a, b, c], 2, [0, 1, 2]);
    h.net.crash(c.peer()); c.asleep = true; await run(14000); expect([b.note, b.s.online, b.s.me]).toEqual(['Lost the room · getting back in', true, 1]);
  });
  it('ends after two minutes when there is no server to meet at', async () => {
    const [a, b] = await h.room(); h.net.up.clear(); a.peer().crashed = true; a.asleep = true; for (const conn of a.peer().conns) conn.close(); b.link()?.close(); await run(100_000); expect(b.closed).toBe(''); await run(40_000); expect(b.closed).toBe('The room closed'); expect([b.s.online, b.s.me, b.note]).toEqual([false, -1, '']);
  });
  it('is called off by leaving', async () => { const [a, b, c] = await h.room(); a.s.close(); await run(20); c.s.close(); await run(30000); expect(c.s.online).toBe(false); expect(c.closed).toBe(''); settled([b], 1, [1]); });
  it('brings the lock, the show and the voices to nobody who was not told them, and leaves no old host behind', async () => {
    const [a, b, c] = await h.room(); await speak([a, b, c]); a.s.giveHost(1); await run(8000); settled([a, b, c], 1, [0, 1, 2]); a.s.setLock(true); a.s.setShow(true); await run(200); expect([b.s.locked, c.s.locked]).toEqual([false, false]); b.s.setLock(true); await run(200); expect([a.s.locked, c.s.locked]).toEqual([true, true]); expect(h.net.peers.filter((p) => !p.destroyed)).toHaveLength(3);
  });
});

describe('guest number 0, when somebody else is host', () => {
  const zero = async (): Promise<[Player, Player, Player]> => { const all = await h.room(); all[0].s.giveHost(2); await run(6000); settled(all, 2, [0, 1, 2]); return all; };
  it('is heard and answered like any other', async () => {
    const [a, b, c] = await zero(), from = [b.log.length, c.log.length]; a.s.say('hello'); a.s.playNotes([[60, 1, 0]]); a.s.askHost({ do: 'pause' } as never); a.s.tellCue(3, true); a.s.askPlay(3); await run(100);
    expect(c.log.slice(from[1])).toEqual(['chat 0 hello', 'played 0 1', 'ask 0 pause', 'cue 0 3 true', 'move 0 3']); expect(b.log.slice(from[0])).toEqual(['chat 0 hello', 'played 0 1']);
    const reel = { clip: { id: 'a'.repeat(32), kind: 'youtube', ref: 'aqz-KE-bpKQ', title: 'A film', by: 1, from: 0 }, at: 0, t: 0, rate: 1, paused: false, hold: false, again: false, mark: 1, live: false, long: 0, run: -1, words: '', shifts: [] } as never; c.s.tellReel(reel, []); await run(100); expect(a.reel).toEqual(reel);
  });
  it('shares, and is stopped by the host and by the lock', async () => {
    const [a, b, c] = await zero(); a.s.startShare(stream('film')); await run(1500); expect([shown(b), shown(c)]).toEqual(['film', 'film']); c.s.endShare(); await run(200); expect([shown(b), shown(c), a.heard(/^unshare/).length]).toEqual([null, null, 1]);
    a.s.startShare(stream('film')); await run(1500); c.s.setLock(true); await run(200); expect([shown(b), shown(c)]).toEqual([null, null]); expect(a.heard(/^unshare/)).toEqual(['unshare host', 'unshare host']); expect(a.s.mayShare).toBe(false);
  });
  it('is missed at once on leaving, and takes the room over when its turn comes', async () => {
    const [a, b, c] = await zero(); c.s.close(); await run(20000); settled([a, b], 0, [0, 1]); b.s.close(); await run(500); expect(a.roster).toEqual([0]);
  });
  it('is let go of at once by a host who is not', async () => { const [a, b, c] = await zero(); a.s.close(); await run(500); expect([b.roster, c.roster]).toEqual([[1, 2], [1, 2]]); });
});

describe('a voice', () => {
  const track = (name: string): never => ({ name }) as never, mic = (name: string): never => ({ name, getAudioTracks: () => [track(name)] }) as never;
  it('goes to the studio from the microphone as soon as there is one, and is told to each listener once', async () => {
    const [a, b, c] = await h.room(); b.s.setVoice(mic('B')); await run(500); expect([heard(a), heard(c)]).toEqual([['1 B'], ['1 B']]); await run(20000); expect([a.voiced, b.voiced, c.voiced]).toEqual([['1 on'], [], ['1 on']]); expect(open('voice')).toHaveLength(0);
  });
  it('is not broken off when its guest changes, whichever way it travels', async () => {
    for (const up of [true, false]) {
      h = house(); h.studios.up = up; const [a, b, c] = await h.room(); for (const p of [a, b, c]) p.s.setVoice(mic(p.name)); await run(3000); const before = [a, b, c].map((p) => p.voiced.length); expect(before).toEqual([2, 2, 2]);
      b.s.change(7); await run(5000); a.s.change(5); await run(5000); expect([heard(a), heard(b), heard(c)], `studio ${up}`).toEqual([['2 C', '7 B'], ['2 C', '5 A'], ['5 A', '7 B']]); expect([a, b, c].map((p) => p.voiced.length)).toEqual(before); for (const p of [a, b, c]) p.s.close();
    }
  });
  it('is over for everyone when the studio lets its owner go and there is no other way', async () => { const [a, b] = await h.room(); b.s.swapVoice(track('B')); await run(500); expect(heard(a)).toEqual(['1 B']); b.studio.barred = true; b.studio.drop(); await run(1500); expect(heard(a)).toEqual([]); });
  it('has one line for each two people after the room has changed hands, and after a guest came back', async () => {
    h.studios.up = false; const all = await h.room(), [a, b, c] = all; await speak(all); a.s.giveHost(1); await run(12000); settled(all, 1, [0, 1, 2]); expect(all.map(heard)).toEqual([['1 B', '2 C'], ['0 A', '2 C'], ['0 A', '1 B']]); expect(open('voice')).toHaveLength(3);
    const line = c.link(); line.cut = true; line.close(); await run(12000); settled(all, 1, [0, 1, 2]); expect(all.map(heard)).toEqual([['1 B', '2 C'], ['0 A', '2 C'], ['0 A', '1 B']]); expect(open('voice')).toHaveLength(3); expect(b.s.isHost).toBe(true);
  });
});

describe('a film', () => {
  it('that began before the studio let its owner in goes through the studio from then on', async () => {
    let let_in = (): void => {}; const [a, b, c] = [h.player('A', 0), h.player('B', 1), h.player('C', 2)], enter = b.studio.enter.bind(b.studio); b.studio.enter = async (room) => { await new Promise<void>((r) => { let_in = r; }); return enter(room); };
    const code = await h.open(a); b.s.join(code); c.s.join(code); await run(14000); b.s.startShare(stream('film')); await run(500); expect([shown(a), shown(c)]).toEqual(['film', 'film']); expect(open('film')).toHaveLength(2); let_in(); await run(3000); expect([shown(a), shown(c)]).toEqual(['film', 'film']); expect(open('film')).toHaveLength(0); expect((b.studio.myFilm as { name: string }).name).toBe('film');
  });
  it('is on every screen within half a second, and off as fast', async () => { const [a, b, c] = await h.room(); b.s.startShare(stream('film')); await run(500); expect([shown(a), shown(c)]).toEqual(['film', 'film']); b.s.stopShare(); await run(100); expect([shown(a), shown(c)]).toEqual([null, null]); });
});

describe('what outlives a change of host', () => {
  it('is the channel, also for whoever comes later', async () => { const [a, b, c] = await h.room(); b.s.setChannel(4); await run(100); a.s.giveHost(2); await run(6000); const d = h.player('D', 5); d.s.join(c.s.code); await run(1500); expect(d.channel).toBe(4); const [x, y] = [h.player('X', 0), h.player('Y', 1)], code = await h.open(x); x.s.setChannel(6); y.s.join(code); await run(1500); x.s.close(); await run(20000); const z = h.player('Z', 3); z.s.join(code); await run(1500); expect(z.channel).toBe(6); });
});

describe('one room after another', () => {
  it('starts clean: nothing of the first is held against the second', async () => {
    const [a, b, c] = await h.room(), z = h.player('Z', 8), other = await h.open(z); a.s.close(); await run(1000); a.s.join(other); await run(30000); settled([a, z], 8, [0, 8]); settled([b, c], 1, [1, 2]); expect(a.closed).toBe('');
  });
  it('does not wait for the heir of the first when the second loses its host', async () => { const [a, b] = await h.room(), z = h.player('Z', 8), y = h.player('Y', 2), other = await h.open(z); y.s.join(other); await run(1500); a.s.giveHost(2); await run(100); b.s.close(); b.s.join(other); await run(1500); z.s.close(); await run(20000); expect(b.heard(/^note/)).toEqual(['note Lost the room · getting back in']); settled([b, y], 1, [1, 2]); });
  it('does not call a guest refused who left the first before being answered', async () => { const a = h.player('A', 0), z = h.player('Z', 8), b = h.player('B', 1), one = await h.open(a), two = await h.open(z); b.s.join(one); while (!b.heard(/^door/).length) await run(5); b.s.close(); b.s.join(two); await run(1500); expect(b.heard(/refused/)).toEqual([]); settled([b, z], 8, [1, 8]); });
  it('frees its name at once when nobody is left to say goodbye to', async () => { const a = h.player('A', 0), b = h.player('B', 1), code = await h.open(a), first = a.peer(); a.s.close(); expect(first.destroyed).toBe(true); const again = await h.open(a); b.s.join(again); await run(1500); const line = b.peer(); b.s.close(); expect(line.destroyed).toBe(true); expect(code).not.toBe(again); });
});

describe('the line to the host', () => {
  it('is one that loses nothing', async () => { const [, b, c] = await h.room(); expect([b.link().reliable, c.link().reliable]).toEqual([true, true]); });
  it('can only be had from the host', async () => { const all = await h.room(), [, b] = all, stranger = new (h.net.peerClass({ offline: false }))({ host: 'own' }); await run(50); const conn = stranger.connect(b.peer().id); await run(500); expect(conn.open).toBe(false); settled(all, 0, [0, 1, 2]); });
  it('tells a choice made by another version so, whatever else is in it, and says nothing to nonsense', async () => {
    const a = h.player('A', 0), code = await h.open(a), stranger = new (h.net.peerClass({ offline: false }))({ host: 'own' }); await run(50); const said: string[] = [], conn = stranger.connect(`midnight-movie-club-${code}`); conn.on('data', (d) => said.push((d as { t: string }).t)); await run(200); expect(said).toEqual(['hello']);
    for (const d of [null, { t: 'pick', v: PROTOCOL }, { t: 'state' }, { t: 'chat', by: 1, text: 'hi' }]) conn.send(d); await run(200); expect(said).toEqual(['hello']); conn.send({ t: 'pick', v: PROTOCOL + 1, shape: 'new' }); await run(200); expect(said).toEqual(['hello', 'mismatch']); expect(a.roster).toEqual([0]);
  });
  it('that cannot be made is put down to the two networks when there is no relay to go by', async () => { const a = h.player('A', 0), b = h.player('B', 1), code = await h.open(a); a.peer().crashed = true; b.s.join(code); await run(60000); expect(b.closed).toContain(`Nobody answered at room ${code}`); expect(b.closed).toContain('cannot reach each other directly'); });
});

describe('whoever shared', () => {
  it('and left, or came back, is not taken for sharing still', async () => {
    for (const back of [false, true]) {
      h = house(); const [a, b, c] = await h.room(); b.s.startShare(stream('film')); await run(1500); let next = b;
      if (back) { const line = b.link(); line.cut = true; line.close(); await run(100); b.s.stopShare(); } else { b.s.close(); await run(500); next = h.player('N', 1); next.s.join(a.s.code); }
      await run(3000); settled([a, next, c], 0, [0, 1, 2]); const from = next.heard(/^unshare/).length; a.s.setLock(true); a.s.endShare(); await run(500); expect(next.heard(/^unshare/), `came back ${back}`).toHaveLength(from); for (const p of [a, b, c, next]) p.s.close();
    }
  });
  it('and stopped it is not told that the host did, and may start another at once', async () => {
    for (const up of [true, false]) { h = house(); h.studios.up = up; const all = await h.room(), [, b] = all; b.s.startShare(stream('film')); await run(15000); b.s.stopShare(); await run(500); expect(all.map(shown)).toEqual([null, null, null]); b.s.startShare(stream('second')); await run(1500); b.s.stopShare(); b.s.startShare(stream('third')); await run(3000); expect(b.heard(/^unshare/), `studio ${up}`).toEqual([]); expect(all.map(shown), `studio ${up}`).toEqual(['third', null, 'third']); for (const p of all) p.s.close(); }
  });
  it('has every direct line of it ended by the lock', async () => { h.studios.up = false; const [a, b, c] = await h.room(); b.s.startShare(stream('film')); await run(15000); expect(open('film')).toHaveLength(2); a.s.setLock(true); await run(500); expect(open('film')).toHaveLength(0); expect([shown(a), shown(c)]).toEqual([null, null]); });
});

describe('a host of another version', () => {
  it('is told of at once, not after a wait', async () => { const [a, b] = await h.room(); void a; b.link().other!.send({ t: 'hello', v: PROTOCOL + 1, taken: [] }); await run(100); expect(b.closed).not.toBe(''); expect(b.s.online).toBe(false); });
});

describe('a screen whose owner loses the room', () => {
  const film = stream('film');
  const away = async (p: Player, ms: number, meanwhile: () => void = () => {}): Promise<void> => { h.net.cut(p.browser, true); await run(15000); expect(p.note).not.toBe(''); meanwhile(); await run(ms); h.net.cut(p.browser, false); await run(15000); };
  const never = (list: Player[]): void => { for (const p of list) expect(p.heard(/^unshare/), p.name).toEqual([]); };
  it('comes back with them, whichever side noticed the line break, and whichever way it travels', async () => {
    for (const up of [true, false]) for (const both of [true, false]) {
      h = house(); h.studios.up = up; const all = await h.room(), [a, b, c] = all, how = `studio ${up}, both sides ${both}`; b.s.startShare(film); await run(15000); expect([shown(a), shown(c)], how).toEqual(['film', 'film']);
      const line = b.link(); line.cut = !both; line.close(); expect(b.note, how).not.toBe(''); await run(15000); settled(all, 0, [0, 1, 2]); expect(all.map(shown), how).toEqual(['film', null, 'film']); expect(open('film'), how).toHaveLength(up ? 0 : 2); never(all);
      b.s.stopShare(); await run(500); expect(all.map(shown), how).toEqual([null, null, null]); for (const p of all) p.s.close();
    }
  });
  it('comes back after a long time away, for whoever came in meanwhile too', async () => { const all = await h.room(), [a, b, c] = all, d = h.player('D', 4); b.s.startShare(film); await run(1500); await away(b, 5000, () => { expect([shown(a), shown(c)]).toEqual([null, null]); d.s.join(a.s.code); }); settled([...all, d], 0, [0, 1, 2, 4]); expect([a, b, c, d].map(shown)).toEqual(['film', null, 'film', 'film']); never(all); });
  it('comes back when the host shares it and gives the room away', async () => {
    for (const up of [true, false]) { h = house(); h.studios.up = up; const all = await h.room(), [a, b, c] = all; a.s.startShare(film); await run(15000); expect([shown(b), shown(c)]).toEqual(['film', 'film']); a.s.giveHost(1); await run(20000); settled(all, 1, [0, 1, 2]); expect(all.map(shown), `studio ${up}`).toEqual([null, 'film', 'film']); never(all); for (const p of all) p.s.close(); }
  });
  it('comes back when the host is gone and its owner is the new one', async () => {
    for (const up of [true, false]) { h = house(); h.studios.up = up; const all = await h.room(), [a, b, c] = all; b.s.startShare(film); await run(15000); a.s.close(); await run(25000); settled([b, c], 1, [1, 2]); expect([shown(b), shown(c)], `studio ${up}`).toEqual([null, 'film']); const d = h.player('D', 4); d.s.join(b.s.code); await run(15000); expect(shown(d)).toBe('film'); never([b, c]); b.s.stopShare(); await run(500); expect([shown(c), shown(d)]).toEqual([null, null]); for (const p of [...all, d]) p.s.close(); }
  });
  it('comes back every time, not only the first', async () => { const all = await h.room(), [a, b, c] = all; b.s.startShare(film); await run(1500); a.s.giveHost(2); await run(6000); c.s.giveHost(1); await run(6000); b.s.giveHost(0); await run(6000); settled(all, 0, [0, 1, 2]); expect(all.map(shown)).toEqual(['film', null, 'film']); never(all); });
  it('does not come back when its owner stopped it meanwhile', async () => { const all = await h.room(), [, b] = all; b.s.startShare(film); await run(1500); await away(b, 1000, () => b.s.stopShare()); settled(all, 0, [0, 1, 2]); expect(all.map(shown)).toEqual([null, null, null]); expect(b.studio.myFilm).toBeNull(); never(all); });
  it('gives way to the lock, and says it was the host', async () => { const all = await h.room(), [a, b] = all; b.s.startShare(film); await run(1500); await away(b, 1000, () => a.s.setLock(true)); settled(all, 0, [0, 1, 2]); expect(all.map(shown)).toEqual([null, null, null]); expect(b.studio.myFilm).toBeNull(); expect(b.heard(/^unshare/)).toEqual(['unshare host']); a.s.setLock(false); await run(5000); expect(all.map(shown)).toEqual([null, null, null]); });
  it('gives way to whoever shares by then, and says so', async () => { const all = await h.room(), [a, b, c] = all; b.s.startShare(film); await run(1500); await away(b, 1000, () => c.s.startShare(stream('other'))); settled(all, 0, [0, 1, 2]); expect(all.map(shown)).toEqual(['other', 'other', null]); expect(b.studio.myFilm).toBeNull(); expect(b.heard(/^unshare/)).toEqual(['unshare somebody else']); expect(a.heard(/^unshare/)).toEqual([]); });
  it('gives way to guest number 0 like to any other', async () => { const all = await h.room(), [a, b, c] = all; a.s.giveHost(2); await run(6000); b.s.startShare(film); await run(1500); await away(b, 1000, () => a.s.startShare(stream('other'))); settled(all, 2, [0, 1, 2]); expect(all.map(shown)).toEqual([null, 'other', 'other']); expect(b.heard(/^unshare/)).toEqual(['unshare somebody else']); expect(c.s.isHost).toBe(true); });
  it('goes up on the way in when it was begun on the way back', async () => { const all = await h.room(), [, b] = all; await away(b, 1000, () => b.s.startShare(film)); settled(all, 0, [0, 1, 2]); expect(all.map(shown)).toEqual(['film', null, 'film']); never(all); });
  it('is never shown to another room', async () => { const [, b] = await h.room(), z = h.player('Z', 8), other = await h.open(z); b.s.startShare(film); await run(1500); h.net.cut(b.browser, true); await run(15000); b.s.close(); h.net.cut(b.browser, false); b.s.join(other); await run(15000); settled([z, b], 8, [1, 8]); expect(shown(z)).toBeNull(); expect(b.studio.myFilm).toBeNull(); });
});
