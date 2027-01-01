import { vi } from 'vitest';
import { FakePeer, FakeStudio, FakeNet, FakeStudios, type Browser, type FakeConn } from './fake-net';
import type { SessionEvents } from '../src/net/session';
import { pickFree, type Reel } from '../src/net/protocol';
import { Session } from '../src/net/session';

export const CAST = 9;

export interface Player {
  name: string;
  s: Session;
  log: string[]; note: string; channel: number;
  closed: string;
  roster: number[];
  seen: Map<number, { at: number; x: number }>;
  asleep: boolean;
  browser: Browser;
  studio: FakeStudio;
  screen: unknown;
  voices: Map<number, unknown>;
  voiced: string[];
  x: number;
  reel: Reel | null;
  page: Map<string, (() => void)[]>;
  happens(event: string): void;
  heard(what: RegExp): string[];
  peer(): FakePeer;
  link(): FakeConn;
}

export interface House {
  net: FakeNet; studios: FakeStudios; players: Player[];
  player(name: string, want: number): Player;
  open(host: Player): Promise<string>;
  room(): Promise<[Player, Player, Player]>;
}

export const run = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); };

export function house(): House {
  const net = FakePeer.net = new FakeNet(), studios = new FakeStudios(), players: Player[] = [];
  Object.assign(globalThis, { window: globalThis, addEventListener: () => {}, document: { addEventListener: () => {}, visibilityState: 'visible' } });
  const player = (name: string, want: number): Player => {
    const p = { name, log: [], note: '', channel: -1, closed: '', roster: [], seen: new Map(), asleep: false, browser: { offline: false }, studio: new FakeStudio(studios), reel: null, screen: null, voices: new Map(), voiced: [], x: want, page: new Map() } as unknown as Player;
    const Peer = net.peerClass(p.browser), log = (text: string): void => { p.log.push(text); };
    const ev: SessionEvents = {
      door: (taken, refused) => { log(`door ${taken.join(',')}${refused ? ' refused' : ''}`); p.s.pick(taken.includes(want) ? pickFree(taken, CAST) : want); },
      assigned: (i) => log(`assigned ${i}`),
      roster: (g) => { p.roster = [...g].sort((a, b) => a - b); log(`roster ${p.roster.join(',')}`); },
      state: (st) => p.seen.set(st.i, { at: Date.now(), x: st.x }),
      screen: (s) => { if (s) p.s.stopShare(); p.screen = s; log(`screen ${s ? 'on' : 'off'}`); },
      voice: (i, s) => { p.voiced.push(`${i} ${s ? 'on' : 'off'}`); if (s) p.voices.set(i, s); else p.voices.delete(i); },
      show: (on) => log(`show ${on}`), channel: (i) => { p.channel = i; },
      swapped: (from, to) => { log(`swapped ${from} ${to}`); const v = p.voices.get(from); if (v) { p.voices.delete(from); p.voices.set(to, v); } },
      chat: (by, text) => log(`chat ${by} ${text}`), unshare: (by) => { p.s.stopShare(); log(`unshare ${by}`); },
      arrived: (i) => { log(`arrived ${i}`); p.s.tellReel(p.reel, [], i); }, reel: (r) => { p.reel = r; },
      ask: (by, ask) => log(`ask ${by} ${ask.do}`), cue: (by, mark, ok) => log(`cue ${by} ${mark} ${ok}`), ownTime: () => log('own time'),
      changed: () => log('changed'), opened: (on) => log(`opened ${on}`), moved: (from, to) => log(`moved ${from} ${to}`), listed: () => log('on the list or off it'), unlisted: () => log('unlisted'),
      note: (t) => { p.note = t; if (t) log(`note ${t}`); },
      notes: (by, n) => log(`played ${by} ${n.length}`), pull: (by, nth, what, spot) => log(`pull ${by} ${nth} ${what} ${spot}`), slots: (nth, m) => log(`slots ${nth} ${m.pull}`), dealt: (d) => log(`dealt ${d.v}`), table: (t) => log(`table ${t.hand}`), bet: (by, what, spot) => log(`bet ${by} ${what} ${spot}`), wheel: (w) => log(`wheel ${w.spin}`), dart: (by, what, x, y) => log(`dart ${by} ${what} ${x} ${y}`), darts: (m) => log(`darts ${m.serial}`), chessmove: (by, what, spot) => log(`chessmove ${by} ${what} ${spot}`), chess: (m) => log(`chess ${m.game}`),
      lay: (by, d) => log(`lay ${by} ${d.what} ${d.which} ${d.left}`), lift: (by, id) => log(`lift ${by} ${id}`), spread: (s) => log(`spread ${s.last}`), feed: (by) => log(`feed ${by}`), fed: (by) => log(`fed ${by}`),
      closed: (why) => { p.closed = why; log(`closed ${why}`); },
    };
    const setEvery = globalThis.setInterval, listen = (event: string, f: () => void): void => { p.page.set(event, [...(p.page.get(event) ?? []), f]); };
    globalThis.setInterval = ((f: () => void, ms: number) => setEvery(() => { if (!p.asleep) f(); }, ms)) as typeof setInterval;
    Object.assign(globalThis, { addEventListener: listen, document: { addEventListener: listen, visibilityState: 'visible' } });
    try { p.s = new Session(CAST, ev, () => Promise.resolve(Peer as never), p.studio); } finally { globalThis.setInterval = setEvery; }
    p.s.callMe(name);
    setEvery(() => { if (!p.asleep && p.s.me >= 0) p.s.sendState({ i: p.s.me, x: p.x, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 }); }, 66);
    const inner = p.s as unknown as { peer: FakePeer; links: Map<number, FakeConn> };
    p.peer = () => inner.peer;
    p.link = () => inner.links.get(-1)!;
    p.happens = (event) => { for (const f of p.page.get(event) ?? []) f(); };
    p.heard = (what) => p.log.filter((l) => what.test(l));
    players.push(p);
    return p;
  };
  const open = (host: Player): Promise<string> => new Promise((resolve, reject) => { host.s.host(host.x).then(resolve, reject); void run(100); });
  return {
    net, studios, players, player, open,
    room: async () => {
      const a = player('A', 0), b = player('B', 1), c = player('C', 2), code = await open(a);
      b.s.join(code); c.s.join(code);
      await run(2000);
      return [a, b, c];
    },
  };
}
