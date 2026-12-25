/**
 * A pretend Cloudflare Realtime SFU, and browsers' ends of the lines to it, for tests. It keeps to what
 * Cloudflare documents (developers.cloudflare.com/realtime/sfu) where the studio depends on it:
 *
 * - One change at a time on a session: while its offer is unanswered, or another request on it is
 *   under way, the next is refused with 406.
 * - A track is there once its sender is connected and packets come; one silent for 30 s is forgotten.
 * - Sending is offered by the browser, receiving by Cloudflare, which then needs an answer.
 * - A change that names a track it does not know fails for that track alone, inside a 200.
 */
const HOP = 40;

interface Track { location: 'local' | 'remote'; mid: string; trackName: string; status: 'active' | 'inactive'; from?: string }
interface Sitting { tracks: Track[]; owes: boolean; busy: boolean; pc: FakePC | null; next: number }

type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };

export class FakeCloud {
  sessions = new Map<string, Sitting>();
  requests: { method: string; path: string; body: Record<string, unknown> | null; auth: string }[] = [];
  /** Refuses everything, as with a wrong secret. */
  refuse = false;
  private made = 0;

  /** The session a browser's line belongs to, by the description it was given. */
  private of(sdp: string): Sitting | undefined { return this.sessions.get(/^s=(\S+)/m.exec(sdp)?.[1] ?? ''); }

  attach(pc: FakePC, sdp: string): void { const s = this.of(sdp); if (s) s.pc = pc; }

  /** What arrives on `mid` of the session of `pc`: how many bytes its sender has sent. */
  bytes(pc: FakePC, mid: string): number {
    const s = [...this.sessions.values()].find((x) => x.pc === pc), t = s?.tracks.find((x) => x.mid === mid && x.status === 'active');
    const src = t?.from ? this.sessions.get(t.from) : undefined, there = src?.tracks.find((x) => x.trackName === t!.trackName && x.status === 'active');
    return there && src!.pc && src!.pc.connectionState === 'connected' ? src!.pc.sentOn(there.mid) : 0;
  }

  /** Cloudflare forgets what `pc` sends on `mid`, as after 30 s of silence. */
  forget(name: string): void { for (const s of this.sessions.values()) for (const t of s.tracks) if (t.location === 'local' && t.trackName === name) t.status = 'inactive'; }

  names(kind: string): string[] { return [...this.sessions.values()].flatMap((s) => s.tracks).filter((t) => t.location === 'local' && t.status === 'active' && t.trackName.startsWith(kind)).map((t) => t.trackName); }

  async fetch(url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<Reply> {
    const body = init.body ? JSON.parse(init.body) as Record<string, unknown> : null, path = url.split('/sessions/')[1];
    this.requests.push({ method: init.method, path, body, auth: init.headers.Authorization });
    const say = (status: number, data: unknown): Reply => ({ ok: status < 300, status, json: () => Promise.resolve(data) });
    const wait = (): Promise<void> => new Promise((r) => { setTimeout(r, HOP); });
    if (this.refuse) { await wait(); return say(401, { errorCode: 'unauthorized' }); }
    if (path === 'new') {
      await wait();
      const id = `session${String(++this.made).padStart(8, '0')}`;
      this.sessions.set(id, { tracks: [], owes: false, busy: false, pc: null, next: 0 });
      return say(201, { sessionId: id });
    }
    const [id, ...rest] = path.split('/'), op = rest.join('/'), s = this.sessions.get(id);
    if (!s || s.pc?.connectionState === 'closed') { await wait(); return say(410, { errorCode: 'session_error' }); }
    if (init.method === 'GET') { await wait(); return s.pc?.connectionState === 'connected' ? say(200, { tracks: s.tracks }) : say(425, { errorCode: 'session_error' }); }
    if (s.busy || (s.owes && op !== 'renegotiate')) { await wait(); return say(406, { errorCode: 'invalid_session_description' }); }
    s.busy = true;
    await wait();
    s.busy = false;
    const offer = (body?.sessionDescription as { sdp: string; type: string } | undefined)?.sdp;
    if (op === 'renegotiate') { if (!s.owes) return say(406, { errorCode: 'invalid_session_description' }); s.owes = false; return say(200, {}); }
    if (op === 'tracks/close') {
      const out = (body!.tracks as { mid: string }[]).map(({ mid }) => {
        const t = s.tracks.find((x) => x.mid === mid && x.status === 'active');
        if (!t) return { mid, errorCode: 'close_track_error' };
        t.status = 'inactive';
        return { mid };
      });
      return say(200, { tracks: out, ...(!body!.force && { sessionDescription: { type: 'answer', sdp: head(id) + sections(offer!) } }) });
    }
    if (op === 'tracks/new') {
      const asked = body!.tracks as { location: string; mid: string; trackName: string; sessionId: string }[];
      if (asked[0].location === 'local') {
        for (const t of asked) s.tracks.push({ location: 'local', mid: t.mid, trackName: t.trackName, status: 'active' });
        return say(200, { tracks: asked.map((t) => ({ mid: t.mid, trackName: t.trackName })), sessionDescription: { type: 'answer', sdp: head(id) + sections(offer!) } });
      }
      const out = asked.map((t) => {
        const src = this.sessions.get(t.sessionId)?.tracks.find((x) => x.trackName === t.trackName && x.status === 'active');
        if (!src) return { ...t, errorCode: 'not_found_track_error' };
        const mid = String(s.next++);
        s.tracks.push({ location: 'remote', mid, trackName: t.trackName, status: 'active', from: t.sessionId });
        return { sessionId: t.sessionId, trackName: t.trackName, mid };
      });
      if (out.every((t) => 'errorCode' in t)) return say(200, { tracks: out });
      s.owes = true;
      return say(200, { requiresImmediateRenegotiation: true, tracks: out, sessionDescription: { type: 'offer', sdp: head(id) + s.tracks.map((t) => section(t.trackName.startsWith('film') ? 'video' : 'audio', t.mid)).join('') } });
    }
    return say(404, { errorCode: 'not_found' });
  }
}

const head = (id: string): string => `v=0\r\ns=${id}\r\n`;
const section = (kind: string, mid: string): string => `m=${kind} 9 UDP/TLS/RTP/SAVPF ${kind === 'audio' ? 111 : 96}\r\na=mid:${mid}\r\n${kind === 'audio' ? 'a=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n' : 'a=rtpmap:96 VP8/90000\r\n'}`;
const sections = (sdp: string): string => sdp.slice(sdp.indexOf('m='));

class FakeTransceiver {
  mid: string | null = null;
  stopped = false;
  packets = 0;
  receiver: { track: { kind: string; mid: string } };
  sender: { track: unknown; replaceTrack: (t: unknown) => Promise<void>; getParameters: () => Record<string, unknown>; setParameters: (p: Record<string, unknown>) => Promise<void> };
  constructor(public kind: string, track: unknown, public init: { sendEncodings?: unknown[] } = {}) {
    this.receiver = { track: { kind, mid: '' } };
    let how: Record<string, unknown> = {};
    this.sender = { track, replaceTrack: (t) => { this.sender.track = t; return Promise.resolve(); }, getParameters: () => ({ ...how }), setParameters: (p) => { how = p; return Promise.resolve(); } };
  }
  stop(): void { this.stopped = true; }
  wants: { mimeType: string }[] = [];
  setCodecPreferences(formats: { mimeType: string }[]): void { this.wants = formats; }
}

/** One browser's line. Everything sent flows at 50 packets a second once it is connected, unless `still`. */
export class FakePC extends EventTarget {
  static cloud: FakeCloud;
  static all: FakePC[] = [];
  /** Lines made while this is set never connect, as on a network that blocks them. */
  static blocked = false;
  connectionState = 'new';
  signalingState = 'stable';
  iceGatheringState = 'complete';
  localDescription: { type: string; sdp: string } | null = null;
  still = false;
  /** The format films come in, and cards that make or play none of it though they said they would. */
  format = 'video/H265';
  unmade = false;
  unplayed = false;
  private list: FakeTransceiver[] = [];
  private nextMid = 0;
  private blocked = FakePC.blocked;
  constructor() {
    super();
    FakePC.all.push(this);
    setInterval(() => { if (this.connectionState === 'connected' && !this.still) for (const t of this.list) if (t.sender.track && !t.stopped) t.packets += 5; }, 100);
  }
  addTransceiver(what: string | { kind: string }, init?: { sendEncodings?: unknown[] }): FakeTransceiver {
    const t = typeof what === 'string' ? new FakeTransceiver(what, null, init) : new FakeTransceiver(what.kind, what, init);
    this.list.push(t);
    return t;
  }
  getTransceivers(): FakeTransceiver[] { return this.list; }
  sentOn(mid: string): number { return this.list.find((t) => t.mid === mid)?.packets ?? 0; }
  private describe(): string { return `v=0\r\ns=browser\r\n${this.list.map((t) => section(t.kind, t.mid!)).join('')}`; }
  createOffer(): Promise<{ type: string; sdp: string }> {
    for (const t of this.list) t.mid ??= String(this.nextMid++);
    return Promise.resolve({ type: 'offer', sdp: this.describe() });
  }
  createAnswer(): Promise<{ type: string; sdp: string }> { return Promise.resolve({ type: 'answer', sdp: this.describe() }); }
  setLocalDescription(d: { type: string; sdp: string }): Promise<void> {
    if (this.signalingState !== (d.type === 'offer' ? 'stable' : 'have-remote-offer')) return Promise.reject(new Error(`local ${d.type} in ${this.signalingState}`));
    this.localDescription = d;
    this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable';
    if (d.type === 'answer') this.connect();
    return Promise.resolve();
  }
  remote: string[] = [];
  setRemoteDescription(d: { type: string; sdp: string }): Promise<void> {
    if (this.signalingState !== (d.type === 'offer' ? 'stable' : 'have-local-offer')) return Promise.reject(new Error(`remote ${d.type} in ${this.signalingState}`));
    this.remote.push(d.sdp);
    this.signalingState = d.type === 'offer' ? 'have-remote-offer' : 'stable';
    FakePC.cloud.attach(this, d.sdp);
    if (d.type === 'offer') for (const m of d.sdp.matchAll(/^m=(\w+)[^]*?^a=mid:(\S+)/gm)) if (!this.list.some((t) => t.mid === m[2])) {
      const t = new FakeTransceiver(m[1], null);
      t.mid = m[2]; t.receiver.track.mid = m[2];
      this.list.push(t);
    }
    if (d.type === 'answer') this.connect();
    return Promise.resolve();
  }
  private connect(): void { if (this.connectionState === 'new' && !this.blocked) setTimeout(() => { if (this.connectionState === 'new') this.turn('connected'); }, HOP); }
  turn(state: string): void { this.connectionState = state; this.dispatchEvent(new Event('connectionstatechange')); }
  close(): void { this.connectionState = 'closed'; this.signalingState = 'closed'; }
  getStats(): Promise<Map<string, object>> {
    return Promise.resolve(new Map<string, object>([['format', { mimeType: this.format }], ...this.list.flatMap((t): [string, object][] => [
      ...(t.sender.track ? [[`out${t.mid}`, { type: 'outbound-rtp', mid: t.mid, packetsSent: t.packets, framesEncoded: this.unmade ? 0 : t.packets }] as [string, object]] : []),
      ...(t.receiver.track.mid ? [[`in${t.mid}`, { type: 'inbound-rtp', kind: t.kind, mid: t.mid, codecId: 'format', framesDecoded: this.unplayed ? 0 : 1, bytesReceived: FakePC.cloud.bytes(this, t.mid!) }] as [string, object]] : []),
    ])]));
  }
}

export class FakeStream {
  constructor(private tracks: { kind: string }[] = []) {}
  getTracks(): { kind: string }[] { return this.tracks; }
}
