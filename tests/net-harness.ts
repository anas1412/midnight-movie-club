import { Session } from '../src/net/session';
import { pickFree, type GuestState } from '../src/net/protocol';
import { Voice } from '../src/net/voice';
import { ScreenShare } from '../src/show/share';

const CAST = 9;
const want = Number(new URLSearchParams(location.search).get('want') ?? 0);
const out = document.getElementById('out')!;
const log: string[] = [];
const note = (line: string): void => {
  log.push(`${new Date().toISOString().slice(11, 23)} ${line}`);
  out.textContent = log.slice(-60).join('\n');
};

const heard = new Map<number, { x: number; at: number }>();
let roster: number[] = [], rosters: number[][] = [], gap: Record<number, number> = {};
const share = new ScreenShare(), voice = new Voice();
const lines = new Set<number>();
let screens = 0;

const session = new Session(CAST, {
  door: (taken, refused) => { note(`door taken=${taken} refused=${refused}`); session.pick(taken.includes(want) ? pickFree(taken, CAST) : want); },
  assigned: (i) => note(`assigned ${i}`),
  roster: (g) => { roster = [...g].sort((a, b) => a - b); rosters.push(roster); note(`roster ${roster}`); },
  state: (s) => { const at = Date.now(), last = heard.get(s.i); if (last) gap[s.i] = Math.max(gap[s.i] ?? 0, at - last.at); heard.set(s.i, { x: s.x, at }); },
  screen: (s) => { note(`screen ${s ? 'on' : 'off'}`); if (s) { screens++; share.watch(s); } else if (!share.own) share.stop(); },
  voice: (i, s) => { note(`voice ${i} ${s ? 'on' : 'off'}`); if (s) { lines.add(i); voice.attach(i, s, { volume: 1, muted: false }); } else { lines.delete(i); voice.detach(i); } },
  show: () => {}, channel: () => {}, chat: (by, text) => note(`chat ${by}: ${text}`),
  swapped: (from, to) => { note(`swapped ${from}->${to}`); voice.move(from, to); },
  unshare: (by) => { note(`unshare ${by}`); if (share.own) share.stop(); }, arrived: () => {}, reel: () => {}, ask: () => {}, cue: () => {}, ownTime: () => {},
  changed: () => note(`changed host=${session.hostIndex} isHost=${session.isHost} broker=${session.brokerName}`),
  note: (t) => { if (t) note(`note ${t}`); },
  opened: () => {}, moved: () => {}, listed: () => {}, unlisted: () => {}, notes: () => {}, feed: () => {}, fed: () => {}, pull: () => {}, slots: () => {}, dealt: () => {}, table: () => {}, bet: () => {}, wheel: () => {}, dart: () => {}, darts: () => {}, chessmove: () => {}, chess: () => {}, lay: () => {}, lift: () => {}, spread: () => {}, closed: (why) => { note(`closed ${why}`); if (!share.own) share.stop(); voice.detachAll(); },
});
share.onChange = (active) => {
  if (share.own && share.source) session.startShare(share.source);
  else if (!active) session.stopShare();
};
voice.onTrack = (track) => session.swapVoice(track);

const sight = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
const coloursSeen = (): number => {
  if (!share.active || !share.video.videoWidth) return 0;
  sight.canvas.width = 64; sight.canvas.height = 36;
  sight.drawImage(share.video, 0, 0, 64, 36);
  return new Set(new Uint32Array(sight.getImageData(0, 0, 64, 36).data.buffer)).size;
};

session.callMe(new URLSearchParams(location.search).get('name') ?? `Tab ${want}`);

const start = Date.now();
setInterval(() => {
  if (session.me < 0) return;
  const s: GuestState = { i: session.me, x: session.me + ((Date.now() - start) / 1000) * 0.01, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 };
  session.sendState(s);
}, 66);

const inner = session as unknown as { peer: { disconnected: boolean; id: string } | null; links: Map<number, { peerConnection?: RTCPeerConnection }> };

Object.assign(window, {
  net: {
    session, log, note,
    host: (): Promise<string> => session.host(want).then((code) => { note(`hosting ${code} on ${session.brokerName}`); return code; }),
    join: (code: string): void => { note(`joining ${code}`); session.join(code); },
    status: () => ({
      me: session.me, isHost: session.isHost, host: session.hostIndex, code: session.code, broker: session.brokerName, roster,
      names: Object.fromEntries(roster.map((i) => [i, session.nameOf(i)])),
      line: inner.peer ? (inner.peer.disconnected ? 'lost' : 'up') : 'none', peerId: inner.peer?.id ?? null,
      heard: Object.fromEntries([...heard].map(([i, h]) => [i, { x: Number(h.x.toFixed(3)), ageMs: Date.now() - h.at }])),
    }),
    talk: async (): Promise<string> => { voice.arm(); session.setVoice(voice.out); return voice.toggleMic(); },
    listen: (): void => { voice.arm(); session.setVoice(voice.out); },
    hasLine: (i: number): boolean => lines.has(i),
    level: (i: number): number => voice.level(i),
    showScreen: () => share.start(),
    hideScreen: (): void => share.stop(),
    picture: () => ({ on: share.active, own: share.own, colours: coloursSeen(), at: share.video.currentTime, screens }),
    forget: (): void => { gap = {}; rosters = []; },
    since: () => ({ gap, rosters }),
    dropHostLink: (): boolean => { const pc = inner.links.get(-1)?.peerConnection; pc?.close(); return !!pc; },
  },
});
note(`ready, wants guest ${want}`);
