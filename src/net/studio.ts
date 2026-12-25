import { iceServers } from './relay';

/**
 * Where the shared screen and the voices travel: the Cloudflare Realtime SFU, which takes one copy of
 * each from whoever sends it and passes it on to everyone else. Browser to browser, the host had to
 * send the screen once for every guest, and each voice went out once for every listener.
 *
 * It is known here only by names the server made up (`id`); who is which guest is the session's to say.
 */
export interface StudioLike {
  /** This browser's name in there, or '' while it is not in. */
  readonly id: string;
  /** Goes into the studio called `room`. Resolves to whether it got in; never rejects. */
  enter(room: string): Promise<boolean>;
  leave(): void;
  /** Whose voices, and whose shared screen, to receive from now on. What is not sent yet comes when it is. */
  want(voices: string[], film: string | null): void;
  /** The voice, or the shared screen, of `id`, once it has arrived. The same stream each time it is asked for. */
  voice(id: string): MediaStream | null;
  film(id: string): MediaStream | null;
  /** What this browser sends, from now on or as soon as it is in; null for nothing. */
  sendVoice(track: MediaStreamTrack | null): void;
  sendFilm(stream: MediaStream | null): void;
  /** Whether this browser can play a film in H.265. Goes false, with a call of onChange, if it says it can and then does not. */
  readonly hevc: boolean;
  /** Whether everybody who watches from in there can play H.265. A film already going out changes format only when it has to. */
  allowHevc(all: boolean): void;
  /** Something arrived or went. */
  onChange: () => void;
  /** The studio let this browser go, or it can no longer be reached. */
  onGone: () => void;
}

/** How long getting in may take before the direct links are used instead. */
const LIMIT = 8000;
/** How long a line may be down before it is given up. Short breaks mend by themselves. */
const PATIENCE = 8000;
/** The film at up to full HD, and above it: 3.6 and 5.4 GB an hour for each viewer. */
const FILM = 8_000_000, LARGE = 12_000_000;
/**
 * What it starts at, in kilobits a second. Started at its full rate, the first picture alone floods the line; the
 * browser takes that for a line of 1.5 Mb/s and needs 20 s to climb back.
 */
const START = 2500;

/**
 * How a film of this size is sent: as it is, 60 pictures a second. In one size only: with a small copy beside it
 * (simulcast), Cloudflare moved viewers with good lines onto the copy, and in H.264 and H.265 alike their picture
 * all but stood still from then on.
 */
export function filmSize(width = 0, height = 0): RTCRtpEncodingParameters {
  return { maxBitrate: width * height > 1920 * 1200 ? LARGE : FILM, maxFramerate: 60 };
}
const isH265 = (f: { mimeType: string }): boolean => /^video\/h265$/i.test(f.mimeType);
/**
 * The browser's video formats in the order to offer them: H.264 first, the rest behind it for whoever lacks it.
 * Left to itself Chrome sends VP8, slower to make at this size and softer for the same data. With `hevc`, H.265
 * before them all: cleaner in fast scenes for the same data, where everybody can play it. The studio passes a
 * film on as it comes, so whoever cannot play the format it is sent in sees nothing. Hence, too, no H.265 behind
 * the others: nothing may be agreed on that was not chosen.
 */
export function sharpFirst<T extends { mimeType: string; sdpFmtpLine?: string }>(formats: T[], hevc = false): T[] {
  const h264 = formats.filter((f) => /^video\/h264$/i.test(f.mimeType)), plain = h264.some((f) => f.sdpFmtpLine?.includes(PLAIN));
  return [...(hevc ? formats.filter(isH265) : []), ...h264.filter((f) => !plain || !f.sdpFmtpLine?.includes(STRICT)), ...formats.filter((f) => !h264.includes(f) && !isH265(f))];
}
/**
 * H.264 Baseline, and Constrained Baseline: the same but for three tools of Baseline's that no browser uses.
 * Chrome has the graphics card make the first and the processor the second, at under half the pictures a second in
 * full HD; Cloudflare agrees only to the second. So Chrome is asked for the first, and Cloudflare told it is the second.
 */
const PLAIN = 'profile-level-id=42001f', STRICT = 'profile-level-id=42e01f';
/** An offer, as it goes to the studio. */
export const toStudio = (sdp: string): string => sdp.replaceAll(PLAIN, STRICT);
/** The studio's answer to `offer`, in the words `offer` used. */
export const fromStudio = (sdp: string, offer: string): string => (offer.includes(PLAIN) ? sdp.replaceAll(STRICT, PLAIN) : sdp);
/** Whether this browser can send, or play, H.265. It lists the format only where the graphics card does the work, and not in its first moments: ask when it matters. */
const knows = (end: 'RTCRtpSender' | 'RTCRtpReceiver'): boolean => globalThis[end]?.getCapabilities?.('video')?.codecs.some(isH265) ?? false;
/** How often the lines are looked at, and how long nothing may arrive before the studio is asked why. */
const LOOK = 2000, FILM_STILL = 4000, VOICE_STILL = 12000;
/** Cloudflare forgets a track that was silent for 30 s. One that starts again after this long is sent afresh. */
const FORGOTTEN = 25000;
/** Waits before asking again for something that was not there yet. */
const AGAIN = [500, 1000, 2000, 4000];

/** Opus settings: the film's sound in full stereo, and a voice as clear as it needs to be. */
const MUSIC = 'stereo=1;sprop-stereo=1;maxaveragebitrate=128000', SPEECH = 'maxaveragebitrate=48000;useinbandfec=1';

/** `sdp` with Opus set to `how` in the media sections named in `mids`. */
export function tuneOpus(sdp: string, mids: string[], how: string): string {
  return sdp.split(/(?=^m=)/m).map((part) => {
    if (!part.startsWith('m=audio') || !mids.includes(/^a=mid:(\S+)/m.exec(part)?.[1] ?? '')) return part;
    const type = /^a=rtpmap:(\d+) opus\/48000/im.exec(part)?.[1];
    if (!type) return part;
    const wanted = how.split(';'), names = wanted.map((w) => w.split('=')[0]);
    const line = new RegExp(`^a=fmtp:${type} ([^\\r\\n]*)`, 'm'), had = line.exec(part)?.[1];
    if (had === undefined) return part.replace(new RegExp(`^(a=rtpmap:${type} [^\\r\\n]*)`, 'm'), `$1\r\na=fmtp:${type} ${how}`);
    const kept = had.split(';').map((x) => x.trim()).filter((x) => x && !names.includes(x.split('=')[0]));
    return part.replace(line, `a=fmtp:${type} ${[...kept, ...wanted].join(';')}`);
  }).join('');
}

/**
 * `sdp` with the films in the media sections named in `mids` started at `kbps`. A browser starts at 300 and
 * feels its way up, slowest while the picture stands still: the first scroll or cut then found no room,
 * and was shrunk to a third of its size. It still slows down by itself if the line is short.
 */
export function startFast(sdp: string, mids: string[], kbps: number): string {
  return sdp.split(/(?=^m=)/m).map((part) => {
    if (!part.startsWith('m=video') || !mids.includes(/^a=mid:(\S+)/m.exec(part)?.[1] ?? '')) return part;
    const types = [...part.matchAll(/^a=rtpmap:(\d+) (?:H264|VP8|VP9|AV1|H265)\//gim)].map((m) => m[1]), how = `x-google-start-bitrate=${kbps}`;
    return types.reduce((out, type) => {
      const line = new RegExp(`^(a=fmtp:${type} [^\\r\\n]*)`, 'm');
      return line.test(out) ? out.replace(line, `$1;${how}`) : out.replace(new RegExp(`^(a=rtpmap:${type} [^\\r\\n]*)`, 'm'), `$1\r\na=fmtp:${type} ${how}`);
    }, part);
  }).join('');
}

/** A connection to the studio. `own` proves to the server that it is this browser's. */
interface Line { pc: RTCPeerConnection; session: string; own: string }
interface Pulled { name: string; stream: MediaStream; mids: string[]; bytes: number; at: number; since: number; kind: 'voice' | 'film'; id: string }
interface Pull { session: string; own: string; same: { id: string; kind: string }[]; got: { id: string; kind: string; name: string; mid: string }[]; sdp: string | null }

/** The work was overtaken: this browser left, or came in again, while it was under way. */
class Overtaken extends Error {}

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const keyOf = (kind: string, id: string): string => `${kind} ${id}`;
/** Names end in the time they were made, so that the newest is the last in order (api/studio.mjs). */
const named = (kind: string): string => `${kind}-${Date.now().toString(36)}`;

/** The offer or answer just made, with the ways to reach this browser written in. */
async function gathered(pc: RTCPeerConnection): Promise<string> {
  // Cloudflare is easy to reach, so its public address seen (srflx) will do; only where that is blocked is a relay worth waiting for.
  for (let i = 0; i < 60 && pc.iceGatheringState !== 'complete'; i++) {
    if (i >= 20 && / typ srflx/.test(pc.localDescription!.sdp)) break;
    await sleep(50);
  }
  return pc.localDescription!.sdp;
}

export class Studio implements StudioLike {
  id = '';
  get hevc(): boolean { return !this.unplayed && knows('RTCRtpReceiver'); }
  onChange: () => void = () => {};
  onGone: () => void = () => {};
  private room = '';
  /** One line to send on and one to receive on: neither has to wait for the other's changes. */
  private up: Line | null = null;
  private down: Line | null = null;
  private wantVoice: MediaStreamTrack | null = null;
  private wantFilm: MediaStream | null = null;
  private mouth: RTCRtpTransceiver | null = null;
  /** `stream` is null once what is sent has to be sent afresh. */
  private sentFilm: { stream: MediaStream | null; parts: RTCRtpTransceiver[]; hevc: boolean; at: number } | null = null;
  private allHevc = false;
  /** H.265 did not come out of this browser's graphics card, or did not play here, though it said it would. */
  private unmade = false;
  private unplayed = false;
  private wanted = new Map<string, { id: string; kind: 'voice' | 'film' }>();
  private pulled = new Map<string, Pulled>();
  /** Goes up with every way in or out, so that late answers to earlier work are dropped. */
  private epoch = 0;
  /** Cloudflare takes one change at a time on each line. */
  private upWork: Promise<void> = Promise.resolve();
  private downWork: Promise<void> = Promise.resolve();
  private downAsked = false;
  private tries = 0;
  private again = 0;
  private looking = 0;
  private broken: number[] = [];
  /** Packets sent when last looked, and since when that number has stood still, for each thing sent. */
  private flow = new Map<string, { packets: number; since: number }>();

  async enter(room: string): Promise<boolean> {
    this.leave();
    const epoch = this.epoch;
    let pc: RTCPeerConnection | null = null;
    try {
      this.room = room;
      const servers = await iceServers();
      this.check(epoch);
      pc = new RTCPeerConnection({ iceServers: servers, bundlePolicy: 'max-bundle' });
      const voice = pc.addTransceiver('audio', { direction: 'sendonly' });
      if (this.wantVoice) await voice.sender.replaceTrack(this.wantVoice);
      await pc.setLocalDescription(await pc.createOffer());
      const sdp = await gathered(pc);
      this.check(epoch);
      const s = await this.ask<{ session: string; own: string; id: string; sdp: string }>('open', { sdp, tracks: [{ mid: voice.mid, name: named('voice') }] });
      this.check(epoch);
      await pc.setRemoteDescription({ type: 'answer', sdp: tuneOpus(s.sdp, [voice.mid!], SPEECH) });
      await this.connected(pc);
      this.check(epoch);
      this.up = { pc, session: s.session, own: s.own };
      this.mouth = voice;
      this.id = s.id;
      this.guard(pc, epoch, () => this.gone());
      this.looking = window.setInterval(() => { void this.look(); }, LOOK);
      // The microphone may have been switched on, and a screen shared, on the way in.
      this.sendVoice(this.wantVoice);
      this.sendFilm(this.wantFilm);
      this.receive();
      return true;
    } catch (e) {
      pc?.close();
      if (!(e instanceof Overtaken)) {
        console.warn('The studio is not available, so players link directly:', e instanceof Error ? e.message : e);
        if (epoch === this.epoch) this.forget();
      }
      return false;
    }
  }

  leave(): void {
    this.forget();
    this.wantFilm = null;
    this.wanted.clear();
  }

  private forget(): void {
    this.epoch++;
    clearInterval(this.looking); clearTimeout(this.again);
    this.up?.pc.close(); this.down?.pc.close();
    this.up = this.down = null; this.id = ''; this.mouth = null; this.sentFilm = null;
    this.pulled.clear(); this.flow.clear(); this.broken = [];
    this.tries = 0; this.downAsked = false;
    this.upWork = this.downWork = Promise.resolve();
  }

  private gone(): void {
    if (!this.id) return;
    this.forget();
    this.onGone();
  }

  private check(epoch: number): void { if (epoch !== this.epoch) throw new Overtaken(); }

  private async ask<T>(op: string, body: object): Promise<T> {
    const answer = await fetch('/api/studio', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, room: this.room, ...body }), signal: AbortSignal.timeout(LIMIT + 2000),
    });
    const out = await answer.json().catch(() => ({})) as T & { error?: string };
    if (!answer.ok) throw new Error(`${op}: ${answer.status} ${out.error ?? ''}`);
    return out;
  }

  private connected(pc: RTCPeerConnection): Promise<void> {
    return new Promise((yes, no) => {
      const timer = setTimeout(() => no(new Error('no connection')), LIMIT);
      const see = (): void => {
        if (pc.connectionState === 'connected') { clearTimeout(timer); yes(); }
        else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { clearTimeout(timer); no(new Error('connection failed')); }
      };
      pc.addEventListener('connectionstatechange', see);
      see();
    });
  }

  /** Calls `lost` once if `pc` breaks and does not mend. */
  private guard(pc: RTCPeerConnection, epoch: number, lost: () => void): void {
    let timer = 0, over = false;
    const end = (): void => { if (over || epoch !== this.epoch) return; over = true; lost(); };
    pc.addEventListener('connectionstatechange', () => {
      clearTimeout(timer);
      if (pc.connectionState === 'failed') end();
      else if (pc.connectionState === 'disconnected') timer = window.setTimeout(end, PATIENCE);
    });
  }

  // Sending.

  sendVoice(track: MediaStreamTrack | null): void {
    this.wantVoice = track;
    // Another track on the same line: nothing to agree with the studio.
    void this.mouth?.sender.replaceTrack(track).catch(() => {});
  }

  sendFilm(stream: MediaStream | null): void {
    this.wantFilm = stream;
    if (!this.up) return;
    const epoch = this.epoch;
    this.upWork = this.upWork.then(() => this.syncFilm(epoch)).catch((e: unknown) => {
      if (e instanceof Overtaken || epoch !== this.epoch) return;
      // The line's offer and answer may be out of step now, and there is no way to tell: start over.
      console.warn('Could not send to the studio:', e);
      this.gone();
    });
  }

  /** An answer from the studio, with the voice, the film and its sound each set as it should be. Every answer covers them all. */
  private tuned(sdp: string, sounds: string[], films: string[]): string {
    return startFast(tuneOpus(tuneOpus(sdp, [this.mouth!.mid!], SPEECH), sounds, MUSIC), films, START);
  }

  allowHevc(all: boolean): void {
    if (all === this.allHevc) return;
    this.allHevc = all;
    // Sent afresh, the picture stands still for some seconds: for someone who could not see it at all, never just for a better format.
    if (!all && this.sentFilm?.hevc) this.sendFilm(this.wantFilm);
  }

  private async syncFilm(epoch: number): Promise<void> {
    this.check(epoch);
    const up = this.up!, { pc } = up, film = this.wantFilm, hevc = this.allHevc && !this.unmade && knows('RTCRtpSender');
    if (this.sentFilm && (this.sentFilm.stream !== film || (this.sentFilm.hevc && !hevc))) {
      const mids = this.sentFilm.parts.map((t) => t.mid!);
      for (const t of this.sentFilm.parts) t.stop();
      this.sentFilm = null;
      for (const m of mids) this.flow.delete(m);
      await pc.setLocalDescription(await pc.createOffer());
      const sdp = await gathered(pc);
      this.check(epoch);
      const out = await this.ask<{ sdp: string | null }>('drop', { session: up.session, own: up.own, mids, sdp: toStudio(sdp) });
      this.check(epoch);
      if (!out.sdp) throw new Error('drop: no answer');
      await pc.setRemoteDescription({ type: 'answer', sdp: this.tuned(fromStudio(out.sdp, sdp), [], []) });
    }
    const tracks = film?.getTracks().filter((t) => t.readyState === 'live') ?? [];
    if (!film || this.sentFilm || !tracks.some((t) => t.kind === 'video')) return;
    const parts = tracks.map((track) => {
      if (track.kind === 'audio') return pc.addTransceiver(track, { direction: 'sendonly' });
      // A film, not a page of slides, which is what a browser takes a shared screen for.
      track.contentHint = 'motion';
      const { width, height } = track.getSettings(), t = pc.addTransceiver(track, { direction: 'sendonly', sendEncodings: [filmSize(width, height)] });
      const formats = globalThis.RTCRtpSender?.getCapabilities?.('video')?.codecs;
      if (formats) t.setCodecPreferences(sharpFirst(formats, hevc));
      return t;
    });
    this.sentFilm = { stream: film, parts, hevc, at: Infinity };
    await pc.setLocalDescription(await pc.createOffer());
    const sdp = await gathered(pc);
    this.check(epoch);
    const sounds = parts.filter((t) => t.sender.track?.kind === 'audio').map((t) => t.mid!);
    const out = await this.ask<{ sdp: string }>('push', {
      session: up.session, own: up.own, sdp: toStudio(tuneOpus(sdp, sounds, MUSIC)),
      tracks: parts.map((t) => ({ mid: t.mid, name: named(sounds.includes(t.mid!) ? 'sound' : 'film') })),
    });
    this.check(epoch);
    await pc.setRemoteDescription({ type: 'answer', sdp: this.tuned(fromStudio(out.sdp, sdp), sounds, parts.map((t) => t.mid!).filter((m) => !sounds.includes(m))) });
    for (const t of parts) if (!sounds.includes(t.mid!)) {
      const how = t.sender.getParameters();
      // Short of data or of time, it sends fewer pictures, never smaller ones: text and faces stay sharp.
      how.degradationPreference = 'maintain-resolution';
      await t.sender.setParameters(how).catch(() => {});
    }
    this.check(epoch);
    this.sentFilm.at = Date.now();
  }

  // Receiving.

  voice(id: string): MediaStream | null { return this.pulled.get(keyOf('voice', id))?.stream ?? null; }
  film(id: string): MediaStream | null { return this.pulled.get(keyOf('film', id))?.stream ?? null; }

  want(voices: string[], film: string | null): void {
    const next = new Map<string, { id: string; kind: 'voice' | 'film' }>();
    for (const id of voices) next.set(keyOf('voice', id), { id, kind: 'voice' });
    if (film) next.set(keyOf('film', film), { id: film, kind: 'film' });
    const news = next.size !== this.wanted.size || [...next.keys()].some((k) => !this.wanted.has(k));
    this.wanted = next;
    if (!news) return;
    this.tries = 0;
    this.receive();
  }

  /** Brings what is received into line with what is wanted, now or right after what is under way. */
  private receive(): void {
    if (!this.id || this.downAsked) return;
    this.downAsked = true;
    clearTimeout(this.again);
    const epoch = this.epoch;
    this.downWork = this.downWork.then(() => { this.downAsked = false; return this.syncDown(epoch); }).catch((e: unknown) => {
      if (e instanceof Overtaken || epoch !== this.epoch) return;
      console.warn('Could not receive from the studio:', e);
      this.mendDown();
    });
  }

  /** The receiving line broke: a new one, and everything on it asked for again. Three times in a minute is too often. */
  private mendDown(): void {
    const now = Date.now();
    this.broken = [...this.broken.filter((t) => now - t < 60000), now];
    if (this.broken.length > 3) { this.gone(); return; }
    this.down?.pc.close();
    this.down = null;
    this.pulled.clear();
    this.onChange();
    this.later();
  }

  private later(): void {
    clearTimeout(this.again);
    this.again = window.setTimeout(() => this.receive(), AGAIN[Math.min(this.tries++, AGAIN.length - 1)]);
  }

  private async syncDown(epoch: number): Promise<void> {
    this.check(epoch);
    const stale = [...this.pulled].filter(([k]) => !this.wanted.has(k));
    if (stale.length) {
      for (const [k] of stale) this.pulled.delete(k);
      await this.dropDown(stale.flatMap(([, p]) => p.mids));
      this.check(epoch);
    }
    const want = [...this.wanted].filter(([k]) => !this.pulled.has(k)).map(([, w]) => w);
    if (!want.length) { this.tries = 0; return; }
    await this.pull(epoch, want);
    if ([...this.wanted.keys()].some((k) => !this.pulled.has(k))) this.later(); else this.tries = 0;
  }

  private async dropDown(mids: string[]): Promise<void> {
    if (this.down && mids.length) await this.ask('drop', { session: this.down.session, own: this.down.own, mids });
  }

  private async pull(epoch: number, want: { id: string; kind: string; have?: string }[]): Promise<void> {
    const out = await this.ask<Pull>('pull', { want, ...(this.down && { session: this.down.session, own: this.down.own }) });
    this.check(epoch);
    if (!out.got.length || !out.sdp) return;
    let line = this.down;
    if (!line) {
      const pc = new RTCPeerConnection({ iceServers: await iceServers(), bundlePolicy: 'max-bundle' });
      if (epoch !== this.epoch) { pc.close(); throw new Overtaken(); }
      line = this.down = { pc, session: out.session, own: out.own };
      this.guard(pc, epoch, () => { if (this.down?.pc === pc) this.mendDown(); });
    }
    const { pc } = line, sounds = out.got.filter((g) => g.kind === 'sound').map((g) => g.mid);
    await pc.setRemoteDescription({ type: 'offer', sdp: out.sdp });
    const answer = await pc.createAnswer();
    // Without this the browser plays stereo as mono.
    await pc.setLocalDescription({ type: 'answer', sdp: tuneOpus(answer.sdp!, sounds, 'stereo=1') });
    const sdp = await gathered(pc);
    this.check(epoch);
    await this.ask('answer', { session: line.session, own: line.own, sdp });
    this.check(epoch);
    const old: string[] = [];
    for (const g of out.got) {
      if (g.kind === 'sound') continue;
      const kind = g.kind as 'voice' | 'film', key = keyOf(kind, g.id);
      const parts = out.got.filter((x) => x.id === g.id && (x === g || (kind === 'film' && x.kind === 'sound')));
      const tracks = parts.flatMap((x) => pc.getTransceivers().find((t) => t.mid === x.mid)?.receiver.track ?? []);
      old.push(...(this.pulled.get(key)?.mids ?? []));
      // A stream of its own each time: whoever plays it sees that it is another.
      this.pulled.set(key, { id: g.id, kind, name: g.name, stream: new MediaStream(tracks), mids: parts.map((x) => x.mid), bytes: -1, at: Date.now(), since: Date.now() });
    }
    this.onChange();
    await this.dropDown(old);
  }

  // Keeping watch.

  /** Looks whether everything still flows, and mends what does not. */
  private async look(): Promise<void> {
    const epoch = this.epoch, { up, down } = this;
    if (!up) return;
    const [sent, got] = await Promise.all([up.pc.getStats(), down?.pc.getStats()]).catch(() => [null, null]);
    if (!sent || epoch !== this.epoch) return;
    const now = Date.now(), packets = new Map<string, number>(), bytes = new Map<string, number>();
    // A graphics card can offer H.265 and then not make it, with too much else to encode. Not one picture by now: H.264 instead.
    if (this.sentFilm?.hevc && now - this.sentFilm.at > FILM_STILL) {
      const mids = this.sentFilm.parts.map((t) => t.mid);
      let made = 0;
      sent.forEach((r: { type: string; mid?: string; framesEncoded?: number }) => { if (r.type === 'outbound-rtp' && mids.includes(r.mid ?? '')) made += r.framesEncoded ?? 0; });
      if (!made) { this.unmade = true; this.sendFilm(this.wantFilm); return; }
    }
    sent.forEach((r: { type: string; mid?: string; packetsSent?: number }) => { if (r.type === 'outbound-rtp' && r.mid) packets.set(r.mid, (packets.get(r.mid) ?? 0) + (r.packetsSent ?? 0)); });
    for (const [mid, n] of packets) {
      const was = this.flow.get(mid);
      if (was?.packets === n) continue;
      this.flow.set(mid, { packets: n, since: now });
      if (!was || now - was.since < FORGOTTEN) continue;
      // It was still for so long that the studio has forgotten it.
      if (this.sentFilm?.parts.some((t) => t.mid === mid)) { this.sentFilm.stream = null; this.sendFilm(this.wantFilm); } else this.gone();
      return;
    }
    const dark = new Set<string>();
    got?.forEach((r: { type: string; mid?: string; kind?: string; bytesReceived?: number; framesDecoded?: number; codecId?: string }) => {
      if (r.type !== 'inbound-rtp' || !r.mid) return;
      bytes.set(r.mid, r.bytesReceived ?? 0);
      if (r.kind === 'video' && r.bytesReceived && !r.framesDecoded && r.codecId && isH265(got.get(r.codecId) as { mimeType: string })) dark.add(r.mid);
    });
    // It comes in H.265 and has not once been played here: say so, and it is sent in H.264.
    const film = [...this.pulled.values()].find((p) => p.kind === 'film' && dark.has(p.mids[0]));
    if (film && this.hevc && now - film.since > FILM_STILL) { this.unplayed = true; this.onChange(); }
    const still: { id: string; kind: string; have: string }[] = [];
    for (const p of this.pulled.values()) {
      const n = bytes.get(p.mids[0]) ?? 0;
      if (n !== p.bytes) { p.bytes = n; p.at = now; }
      else if (now - p.at > (p.kind === 'film' ? FILM_STILL : VOICE_STILL)) { p.at = now; still.push({ id: p.id, kind: p.kind, have: p.name }); }
    }
    if (!still.length) return;
    // Perhaps it is sent under another name now. If it is the same one, there is just nothing to see or hear.
    this.downWork = this.downWork.then(() => { this.check(epoch); return this.pull(epoch, still.filter((s) => this.wanted.has(keyOf(s.kind, s.id)))); }).catch((e: unknown) => {
      if (!(e instanceof Overtaken) && epoch === this.epoch) this.mendDown();
    });
  }
}
