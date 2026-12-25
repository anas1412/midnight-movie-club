import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { slip } from '../api/studio.mjs';
import { FakeCloud, FakePC, FakeStream } from './fake-cloud';
import { filmSize, fromStudio, sharpFirst, startFast, Studio, toStudio, tuneOpus } from '../src/net/studio';

const ROOM = 'a'.repeat(32), OTHER = 'b'.repeat(32), SECRET = 'not a real one';
let cloud: FakeCloud;

/** Asks the real server function, which asks the pretend Cloudflare. */
async function serve(body: unknown, headers: Record<string, string> = { origin: 'https://club.test', host: 'club.test' }, method = 'POST'): Promise<{ code: number; data: Record<string, unknown> }> {
  const out = { code: 0, data: {} as Record<string, unknown> };
  const res = { setHeader: () => {}, status: (n: number) => { out.code = n; return res; }, json: (d: Record<string, unknown>) => { out.data = d; } };
  await handler({ method, headers, body }, res);
  return out;
}
const run = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const track = (kind: string): MediaStreamTrack => ({ kind, readyState: 'live', getSettings: () => ({ width: 1920, height: 1080 }) }) as unknown as MediaStreamTrack;
const film = (): MediaStream => new FakeStream([track('video'), track('audio')]) as unknown as MediaStream;

class Watched extends Studio {
  losses = 0;
  override onGone = (): void => { this.losses++; };
}
async function enter(room = ROOM): Promise<Watched> {
  const s = new Watched();
  s.sendVoice(track('audio'));
  const going = s.enter(room);
  await run(1000);
  expect(await going).toBe(true);
  return s;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  cloud = FakePC.cloud = new FakeCloud();
  FakePC.all = []; FakePC.blocked = false;
  vi.stubEnv('REALTIME_APP_ID', 'app'); vi.stubEnv('REALTIME_APP_SECRET', SECRET);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('RTCPeerConnection', FakePC);
  vi.stubGlobal('MediaStream', FakeStream);
  vi.stubGlobal('fetch', async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    if (url.startsWith('https://rtc.live.cloudflare.com/')) return cloud.fetch(url, init);
    if (url !== '/api/studio') return { ok: false, status: 503, json: () => Promise.resolve({}) };
    const { code, data } = await serve(init.body);
    return { ok: code === 200, status: code, json: () => Promise.resolve(data) };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the studio, by way of its server function', () => {
  it('brings each the voice of the other, over one line', async () => {
    const a = await enter(), b = await enter();
    a.want([b.id], null); b.want([a.id], null);
    await run(1500);
    expect(a.voice(b.id)).not.toBe(null);
    expect(b.voice(a.id)).not.toBe(null);
    expect(a.voice(b.id)).toBe(a.voice(b.id));
    expect(a.film(b.id)).toBe(null);
  });
  it('brings the film with its sound, in one size and stereo, and stops when it does', async () => {
    const a = await enter(), b = await enter();
    b.want([a.id], a.id);
    await run(1000);
    expect(b.film(a.id)).toBe(null);
    a.sendFilm(film());
    await run(5000);
    expect(b.film(a.id)!.getTracks().map((t) => t.kind).sort()).toEqual(['audio', 'video']);
    const up = FakePC.all[0], video = up.getTransceivers().find((t) => t.kind === 'video')!;
    expect(video.init.sendEncodings).toHaveLength(1);
    expect(up.remote.at(-1)).toContain('stereo=1');
    // The voice keeps its own setting through every change the film makes.
    expect(up.remote.every((sdp) => sdp.includes('maxaveragebitrate=48000'))).toBe(true);
    // It starts at a rate the line takes without choking, and comes down in pictures a second before it comes down in size.
    expect(up.remote.at(-1)).toContain('x-google-start-bitrate=2500');
    expect(video.sender.getParameters().degradationPreference).toBe('maintain-resolution');
    expect(JSON.stringify(cloud.requests)).not.toContain('simulcast');
    a.sendFilm(null); b.want([a.id], null);
    await run(1000);
    expect(b.film(a.id)).toBe(null);
    expect(b.voice(a.id)).not.toBe(null);
    expect(cloud.names('film')).toEqual([]);
  });
  it('never makes two changes to one line at once, however fast they come', async () => {
    const all = [await enter(), await enter(), await enter(), await enter()];
    const [a, ...rest] = all;
    for (const s of all) s.want(all.filter((x) => x !== s).map((x) => x.id), s === a ? null : a.id);
    a.sendFilm(film()); a.sendFilm(null); a.sendFilm(film());
    await run(20);
    rest[0].want([a.id], null); rest[0].want([a.id, rest[1].id], a.id); rest[1].want([], null);
    await run(8000);
    expect(console.warn).not.toHaveBeenCalled();
    expect(all.map((s) => s.losses)).toEqual([0, 0, 0, 0]);
    expect(rest[0].film(a.id)).not.toBe(null);
    expect(rest[0].voice(rest[2].id)).toBe(null);
    expect(rest[1].film(a.id)).toBe(null);
  });
  it('shows the second film when the first is swapped for it', async () => {
    const a = await enter(), b = await enter();
    b.want([], a.id); a.sendFilm(film());
    await run(3000);
    const first = b.film(a.id);
    a.sendFilm(film());
    await run(9000);
    expect(b.film(a.id)).not.toBe(null);
    expect(b.film(a.id)).not.toBe(first);
    expect(cloud.names('film')).toHaveLength(1);
  });
  it('sends a film afresh that stood still until it was forgotten', async () => {
    const a = await enter(), b = await enter();
    b.want([], a.id); a.sendFilm(film());
    await run(3000);
    const first = b.film(a.id), video = FakePC.all[0].getTransceivers().find((t) => t.kind === 'video')!;
    const held = video.sender.track;
    video.sender.track = null;
    await run(31000);
    cloud.forget(cloud.names('film')[0]);
    expect(b.film(a.id)).toBe(first);
    video.sender.track = held;
    await run(12000);
    expect(b.film(a.id)).not.toBe(first);
    expect(a.losses).toBe(0);
  });
  it('leaves a paused film alone', async () => {
    const a = await enter(), b = await enter();
    b.want([], a.id); a.sendFilm(film());
    await run(3000);
    const first = b.film(a.id);
    FakePC.all[0].getTransceivers().find((t) => t.kind === 'video')!.sender.track = null;
    await run(15000);
    expect(b.film(a.id)).toBe(first);
  });
  it('mends the receiving line by itself, and lets go when the sending one is lost', async () => {
    const a = await enter(), b = await enter();
    b.want([a.id], null);
    await run(1500);
    const down = FakePC.all.at(-1)!;
    down.turn('disconnected');
    await run(3000);
    down.turn('connected');
    await run(9000);
    expect(FakePC.all.at(-1)).toBe(down);
    down.turn('failed');
    await run(2500);
    expect(FakePC.all.at(-1)).not.toBe(down);
    expect(b.voice(a.id)).not.toBe(null);
    expect(b.losses).toBe(0);
    FakePC.all[1].turn('failed');
    expect([b.losses, b.id]).toEqual([1, '']);
  });
  it('is done without when it is not set up, refuses, or cannot be reached', async () => {
    const attempt = async (): Promise<boolean> => { const s = new Studio(), going = s.enter(ROOM); await run(12000); expect(s.id).toBe(''); return going; };
    vi.stubEnv('REALTIME_APP_SECRET', '');
    expect(await attempt()).toBe(false);
    vi.stubEnv('REALTIME_APP_SECRET', SECRET);
    cloud.refuse = true;
    expect(await attempt()).toBe(false);
    cloud.refuse = false; FakePC.blocked = true;
    expect(await attempt()).toBe(false);
  });
  it('drops what was under way when it is left', async () => {
    const s = new Studio(), going = s.enter(ROOM);
    await run(20);
    s.leave();
    await run(3000);
    expect(await going).toBe(false);
    expect(s.id).toBe('');
    expect(FakePC.all.every((p) => p.connectionState === 'closed')).toBe(true);
  });
});

describe('a film in H.265', () => {
  /** What the film was last offered in. */
  const format = (n = 0): string => (FakePC.all[n].getTransceivers().filter((t) => t.kind === 'video').at(-1)! as unknown as { wants: { mimeType: string }[] }).wants[0].mimeType;
  const films = (): string[] => cloud.requests.filter((r) => JSON.stringify(r.body).includes('"location":"local"') && JSON.stringify(r.body).includes('film-')).map((r) => r.path);
  beforeEach(() => {
    const codecs = ['H264', 'H265', 'VP8'].map((n) => ({ mimeType: `video/${n}` })), getCapabilities = (): object => ({ codecs });
    vi.stubGlobal('RTCRtpSender', { getCapabilities }); vi.stubGlobal('RTCRtpReceiver', { getCapabilities });
  });
  it('goes out when everybody can play it', async () => {
    const a = await enter();
    expect(a.hevc).toBe(true);
    a.sendFilm(film()); await run(1000);
    expect(format()).toBe('video/H264');
    // Nobody is made to wait for a better format in the middle of a film.
    a.allowHevc(true); await run(10000);
    expect([format(), films().length]).toEqual(['video/H264', 1]);
    a.sendFilm(film()); await run(10000);
    expect([format(), films().length]).toEqual(['video/H265', 2]);
  });
  it('is sent again in H.264 when someone comes who cannot, and those already watching see it again', async () => {
    const a = await enter(), b = await enter();
    a.allowHevc(true); a.sendFilm(film()); b.want([], a.id);
    await run(4000);
    const before = b.film(a.id);
    expect([format(), before !== null]).toEqual(['video/H265', true]);
    a.allowHevc(false);
    await run(9000);
    expect(format()).toBe('video/H264');
    expect(b.film(a.id)).not.toBe(before);
    expect(cloud.names('film')).toHaveLength(1);
  });
  it('is given up by a graphics card that makes none of it', async () => {
    const a = await enter();
    FakePC.all[0].unmade = true;
    a.allowHevc(true); a.sendFilm(film());
    await run(3000);
    expect(format()).toBe('video/H265');
    await run(8000);
    expect([format(), films().length]).toEqual(['video/H264', 2]);
    await run(20000);
    expect(films()).toHaveLength(2);
  });
  it('is said to be of no use by a browser that gets it and plays none', async () => {
    const a = await enter(), b = await enter();
    a.allowHevc(true); a.sendFilm(film()); b.want([], a.id);
    await run(3000);
    expect(b.hevc).toBe(true);
    FakePC.all.at(-1)!.unplayed = true;
    let told = 0; b.onChange = () => { told++; };
    await run(8000);
    expect([b.hevc, told]).toEqual([false, 1]);
  });
});

describe('what the server function lets through', () => {
  const sdp = 'v=0\r\nm=audio 9 X 111\r\n';
  it('answers only this site, only by POST, only a room by its secret name, and only when set up', async () => {
    expect((await serve({ op: 'open', room: ROOM }, { origin: 'https://other.test', host: 'club.test' })).code).toBe(403);
    expect((await serve({ op: 'open', room: ROOM }, { host: 'club.test' })).code).toBe(403);
    expect((await serve({ op: 'open', room: ROOM }, undefined, 'GET')).code).toBe(405);
    expect((await serve({ op: 'open', room: 'ABC234' })).code).toBe(400);
    expect((await serve({ op: 'constructor', room: ROOM })).code).toBe(400);
    expect((await serve('{')).code).toBe(400);
    vi.stubEnv('REALTIME_APP_ID', '');
    expect((await serve({ op: 'open', room: ROOM })).code).toBe(503);
    expect(cloud.requests).toEqual([]);
  });
  it('lets nobody touch a session that is not theirs, or receive from another room', async () => {
    const mine = 'session00000001', id = `${mine}.${slip(SECRET, 'see', ROOM, mine)}`;
    const base = { room: ROOM, session: mine, sdp, tracks: [{ mid: '0', name: 'voice-abcd' }], mids: ['0'] };
    // What the whole room is told is not enough to change anything.
    for (const own of [undefined, '', id.split('.')[1], slip(SECRET, 'own', OTHER, mine)]) for (const op of ['push', 'drop', 'answer']) expect((await serve({ ...base, op, own })).code).toBe(403);
    expect((await serve({ op: 'pull', room: OTHER, want: [{ id, kind: 'voice' }] })).code).toBe(403);
    expect((await serve({ op: 'pull', room: ROOM, want: [{ id: `${mine}.${'x'.repeat(32)}`, kind: 'voice' }] })).code).toBe(403);
    expect(cloud.requests).toEqual([]);
  });
  it('sends nothing on that is not of the expected form', async () => {
    const mine = '../../other/sessions/x', own = slip(SECRET, 'own', ROOM, mine);
    expect((await serve({ op: 'drop', room: ROOM, session: mine, own, mids: ['0'] })).code).toBe(403);
    const good = 'session00000001', key = slip(SECRET, 'own', ROOM, good);
    expect((await serve({ op: 'push', room: ROOM, session: good, own: key, sdp, tracks: [{ mid: '0', name: 'anything' }] })).code).toBe(400);
    expect((await serve({ op: 'push', room: ROOM, session: good, own: key, sdp: 'x', tracks: [{ mid: '0', name: 'voice-abcd' }] })).code).toBe(400);
    expect(cloud.requests).toEqual([]);
  });
  it('keeps the secret to itself', async () => {
    cloud.refuse = true;
    const asked = serve({ op: 'open', room: ROOM, sdp, tracks: [{ mid: '0', name: 'voice-abcd' }] });
    await run(500);
    const no = await asked;
    expect(no.code).toBe(502);
    expect(JSON.stringify(no)).not.toContain(SECRET);
    expect(cloud.requests[0].auth).toBe(`Bearer ${SECRET}`);
  });
});

describe('the film', () => {
  it('goes out at its own size and 60 pictures a second', () => {
    expect(filmSize(1920, 1080)).toEqual({ maxFramerate: 60, maxBitrate: 8_000_000 });
    expect(filmSize(3840, 2160)).toEqual({ maxFramerate: 60, maxBitrate: 12_000_000 });
  });
  it('is offered in H.264 first, and in everything else behind it', () => {
    const names = ['VP8', 'rtx', 'H264', 'AV1', 'H264', 'VP9'].map((n, i) => ({ mimeType: `video/${n}`, i }));
    expect(sharpFirst(names).map((f) => f.i)).toEqual([2, 4, 0, 1, 3, 5]);
  });
  it('is offered in H.265 before all when everyone can play it, and otherwise not at all', () => {
    const names = ['VP8', 'H264', 'H265'].map((n, i) => ({ mimeType: `video/${n}`, i }));
    expect(sharpFirst(names, true).map((f) => f.i)).toEqual([2, 1, 0]);
    expect(sharpFirst(names).map((f) => f.i)).toEqual([1, 0]);
  });
  it('asks Chrome for the H.264 its graphics card makes, under the name Cloudflare knows it by', () => {
    const h264 = (id: string): { mimeType: string; sdpFmtpLine: string } => ({ mimeType: 'video/H264', sdpFmtpLine: `packetization-mode=1;profile-level-id=${id}` });
    const [card, processor] = [h264('42001f'), h264('42e01f')];
    expect(sharpFirst([processor, card])).toEqual([card]);
    // Firefox and Safari know only the one, and keep it, as it is.
    expect(sharpFirst([processor])).toEqual([processor]);
    const said = toStudio(`a=fmtp:103 ${card.sdpFmtpLine}\r\n`);
    expect(said).toBe(`a=fmtp:103 ${processor.sdpFmtpLine}\r\n`);
    expect(fromStudio(said, `a=fmtp:103 ${card.sdpFmtpLine}\r\n`)).toContain('42001f');
    expect(fromStudio(said, said)).toBe(said);
  });
  it('starts fast in its own section only, whatever format is agreed', () => {
    const video = (mid: string): string => `m=video 9 X 96 97 98\r\na=mid:${mid}\r\na=rtpmap:96 H264/90000\r\na=fmtp:96 packetization-mode=1\r\na=rtpmap:97 rtx/90000\r\na=fmtp:97 apt=96\r\na=rtpmap:98 VP8/90000\r\n`;
    const out = startFast(`v=0\r\n${video('1')}${video('2')}`, ['2'], 8000), [, one, two] = out.split(/(?=^m=)/m);
    expect(one).toBe(video('1'));
    expect(two).toContain('a=fmtp:96 packetization-mode=1;x-google-start-bitrate=8000\r\n');
    expect(two).toContain('a=rtpmap:98 VP8/90000\r\na=fmtp:98 x-google-start-bitrate=8000\r\n');
    expect(two).toContain('a=fmtp:97 apt=96\r\n');
  });
});

describe('Opus settings', () => {
  const sdp = 'v=0\r\nm=audio 9 X 111\r\na=mid:0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;stereo=0\r\nm=audio 9 X 111\r\na=mid:1\r\na=rtpmap:111 opus/48000/2\r\n';
  it('go to the named section only, over what was there', () => {
    const out = tuneOpus(sdp, ['0'], 'stereo=1;maxaveragebitrate=128000');
    expect(out).toContain('a=fmtp:111 minptime=10;stereo=1;maxaveragebitrate=128000\r\nm=audio');
    expect(out.match(/fmtp/g)).toHaveLength(1);
  });
  it('are added where there were none', () => {
    expect(tuneOpus(sdp, ['1'], 'stereo=1')).toContain('a=mid:1\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 stereo=1');
  });
});
