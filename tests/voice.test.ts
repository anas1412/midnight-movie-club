import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loudness, Voice } from '../src/net/voice';
import { FakeStream, FakeTrack, FakeVideo } from './fake-page';

const LOUD = 0.08, wires = new Map<unknown, unknown>();
let sound: Map<unknown, number>, asked: ReturnType<typeof vi.fn>, voice: Voice, mic: FakeTrack, contexts: FakeContext[];
class FakeSource {
  constructor(public stream: FakeStream) {}
  connect(meter: unknown): void { wires.set(meter, this); }
  disconnect(): void { for (const [meter, from] of wires) if (from === this) wires.delete(meter); }
}
class FakeMeter {
  getFloatTimeDomainData(into: Float32Array): void { into.fill(sound.get((wires.get(this) as FakeSource | undefined)?.stream) ?? 0); }
}
class FakeContext {
  resumed = 0;
  constructor() { contexts.push(this); }
  async resume(): Promise<void> { this.resumed++; }
  createMediaStreamDestination(): { stream: FakeStream } { return { stream: new FakeStream([new FakeTrack('audio')]) }; }
  createMediaStreamSource(stream: FakeStream): FakeSource { return new FakeSource(stream); }
}
beforeEach(() => {
  wires.clear(); sound = new Map(); contexts = []; FakeVideo.all = []; mic = new FakeTrack('audio');
  const input = new FakeStream([mic]); sound.set(input, LOUD);
  asked = vi.fn(async () => input);
  vi.stubGlobal('MediaStream', FakeStream); vi.stubGlobal('AudioContext', FakeContext); vi.stubGlobal('AnalyserNode', FakeMeter);
  vi.stubGlobal('Audio', class extends FakeVideo { constructor() { super('audio'); } });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: asked } });
  voice = new Voice();
});
afterEach(() => { vi.unstubAllGlobals(); });
const speaker = (): FakeStream => { const s = new FakeStream([new FakeTrack('audio')]); sound.set(s, LOUD); return s; };
const attach = (i: number, s = speaker(), setting = { volume: 1, muted: false }): FakeVideo => { voice.attach(i, s as unknown as MediaStream, setting); return FakeVideo.all.at(-1)!; };
const sent = (): unknown[] => voice.out.getAudioTracks();

describe('one\'s own voice', () => {
  it('has a silent line from the start, so that the microphone can come on later without a new call', () => {
    expect([voice.armed, sent().length]).toEqual([false, 0]);
    voice.arm(); expect([voice.armed, sent().length]).toEqual([true, 1]); expect(sent()).not.toContain(mic);
    voice.arm(); expect([contexts.length, contexts[0].resumed, sent().length]).toEqual([1, 1, 1]);
  });
  it('is not asked for before the house has any sound', async () => { expect(await voice.toggleMic()).toBe('unarmed'); expect(asked).not.toHaveBeenCalled(); });
  it('takes the place of the silence when the microphone comes on, and is handed on', async () => {
    const handed: unknown[] = []; voice.onTrack = (t) => handed.push(t); voice.arm();
    expect(await voice.toggleMic()).toBe('on');
    expect([voice.micOn, sent(), handed]).toEqual([true, [mic], [mic]]);
    expect(asked).toHaveBeenCalledWith({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  });
  it('is off and on again with the same microphone, and really silent in between', async () => {
    voice.arm(); await voice.toggleMic(); expect(voice.myLevel()).toBeGreaterThan(0.5);
    expect([await voice.toggleMic(), voice.micOn, mic.enabled, voice.myLevel()]).toEqual(['off', false, false, 0]);
    expect([await voice.toggleMic(), voice.micOn, mic.enabled]).toEqual(['on', true, true]); expect(asked).toHaveBeenCalledTimes(1);
  });
  it('stays off, says why and can be tried again when the microphone is refused', async () => {
    asked.mockRejectedValueOnce(new DOMException('', 'NotFoundError')); voice.arm();
    expect([await voice.toggleMic(), voice.micOn, sent().includes(mic)]).toEqual(['missing', false, false]);
    expect(await voice.toggleMic()).toBe('on');
  });
});

describe('somebody else\'s voice', () => {
  beforeEach(() => { voice.arm(); });
  it('is played, as loud as it was set for them, and seen to be speaking', () => {
    const s = speaker(), audio = attach(3, s, { volume: 0.5, muted: false });
    expect([audio.srcObject, audio.paused, audio.autoplay, audio.volume, audio.muted]).toEqual([s, false, true, 0.5, false]);
    expect(voice.level(3)).toBeGreaterThan(0.5); expect(voice.level(4)).toBe(0);
  });
  it('is quiet when muted, and never louder than full or less than nothing', () => {
    const audio = attach(3, speaker(), { volume: 1, muted: true }); expect(audio.muted).toBe(true);
    voice.set(3, { volume: 4, muted: false }); expect([audio.volume, audio.muted]).toEqual([1, false]);
    voice.set(3, { volume: -1, muted: false }); expect(audio.volume).toBe(0);
    expect(() => voice.set(8, { volume: 1, muted: false })).not.toThrow();
  });
  it('stops when they go', () => {
    const audio = attach(3); voice.detach(3);
    expect([audio.paused, audio.srcObject, voice.level(3), wires.size]).toEqual([true, null, 0, 0]);
  });
  it('that comes anew takes the place of the old one', () => { const old = attach(3), now = attach(3); expect([old.paused, now.paused]).toEqual([true, false]); });
  it('goes with them when they change guest', () => {
    const audio = attach(3); voice.move(3, 5); voice.move(7, 5);
    expect(voice.level(3)).toBe(0); expect(voice.level(5)).toBeGreaterThan(0.5);
    voice.set(5, { volume: 0.2, muted: false }); expect(audio.volume).toBe(0.2);
  });
  it('is over for everybody at once when the room is left', () => { const all = [attach(1), attach(2)]; voice.detachAll(); expect(all.map((a) => a.paused)).toEqual([true, true]); });
  it('is started again when the browser had held it back, and left alone when it plays', () => {
    const held = attach(1), fine = attach(2); held.paused = true;
    const play = vi.spyOn(fine, 'play'); voice.resume();
    expect([held.paused, play.mock.calls.length, contexts[0].resumed]).toEqual([false, 0, 1]);
  });
  it('is not played before the house has any sound', () => { const quiet = new Voice(); quiet.attach(1, speaker() as unknown as MediaStream, { volume: 1, muted: false }); expect(FakeVideo.all).toEqual([]); });
});

it('takes the hiss of a room for silence and a shout for no more than full', () => {
  const at = (v: number): number => loudness(new Float32Array(256).fill(v));
  expect([at(0), at(0.01), at(1), loudness(new Float32Array(0))]).toEqual([0, 0, 1, 0]);
  expect(at(0.05)).toBeCloseTo(0.342, 3); expect(at(-0.05)).toBeCloseTo(0.342, 3);
});
